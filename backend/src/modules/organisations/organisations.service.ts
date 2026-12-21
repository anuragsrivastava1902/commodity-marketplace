import { prisma } from '../../config/prisma';
import { AppError, ConflictError, NotFoundError, ValidationError } from '../../utils/errors';
import { findPath } from '../locations/locations.repository';
import { toOrganisation } from './organisations.mapper';
import * as repository from './organisations.repository';
import { assertOwner } from './organisations.access';
import type { CreateOrganisationBody, UpdateOrganisationBody } from './organisations.schema';

const NAME_TAKEN = () =>
  new ConflictError('A business with this name already exists at this place', [
    { field: 'name', code: 'NAME_TAKEN' },
  ]);

const ALREADY_HAS_ORGANISATION = () =>
  new ConflictError('You already have a business', [
    { field: 'organisation', code: 'ALREADY_HAS_ORGANISATION' },
  ]);

function isUniqueError(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

function locationProblem(code: string, message: string) {
  return new ValidationError(message, [{ field: 'locationId', code }]);
}

// The place of a business must exist, be a village and be switched on.
export async function assertVillageIsUsable(tx: repository.Tx, locationId: string) {
  const place = await tx.location.findUnique({ where: { id: locationId } });
  if (!place) {
    throw new AppError(404, 'NOT_FOUND', 'The place was not found', [
      { field: 'locationId', code: 'LOCATION_NOT_FOUND' },
    ]);
  }
  if (place.type !== 'VILLAGE') {
    throw locationProblem('LOCATION_MUST_BE_VILLAGE', 'Choose a village');
  }
  if (!place.isActive) {
    throw locationProblem('LOCATION_INACTIVE', 'This place is switched off');
  }
}

// Reads the answer for a business and its owner row (the place path is ONE recursive query).
async function describeOrganisation(
  organisation: Parameters<typeof toOrganisation>[0] & { locationId: string },
  role: 'OWNER' | 'MEMBER',
) {
  const path = await findPath(organisation.locationId);
  return toOrganisation(organisation, role, path);
}

// The checks and the writing of a new business, inside a transaction the caller owns. The
// business and its owner row are saved together or not at all (never a business without an
// owner). Used by `createOrganisation` and by the first listing of a person (Step 1.6).
export async function createOrganisationInTransaction(
  tx: repository.Tx,
  userId: string,
  input: CreateOrganisationBody,
) {
  // One request at a time per place, so the name check below cannot be beaten.
  await repository.lockPlace(tx, input.locationId);

  await assertVillageIsUsable(tx, input.locationId);

  if (await repository.findMembershipOfUser(userId, tx)) throw ALREADY_HAS_ORGANISATION();
  if (await repository.nameExistsAtPlace(tx, input.locationId, input.name)) throw NAME_TAKEN();

  return tx.organisation.create({
    data: {
      name: input.name,
      businessType: input.businessType,
      phone: input.phone,
      locationId: input.locationId,
      members: { create: { userId, role: 'OWNER' } },
    },
  });
}

// A person sets up their business.
export async function createOrganisation(userId: string, input: CreateOrganisationBody) {
  try {
    const created = await prisma.$transaction((tx) =>
      createOrganisationInTransaction(tx, userId, input),
    );
    return { organisation: await describeOrganisation(created, 'OWNER') };
  } catch (error) {
    // The database rules caught what the checks could not (two requests at the very same
    // moment). Find out which rule it was: did this person get a business in the meantime?
    if (isUniqueError(error)) {
      if (await repository.findMembershipOfUser(userId)) throw ALREADY_HAS_ORGANISATION();
      throw NAME_TAKEN();
    }
    throw error;
  }
}

// The business of the logged-in person, or null (a normal state: "not set up yet").
export async function getMyOrganisation(userId: string) {
  const membership = await repository.findMembershipOfUser(userId);
  if (!membership) return { organisation: null };
  return { organisation: await describeOrganisation(membership.organisation, membership.role) };
}

// The owner changes the business. Only the fields that are sent change.
export async function updateOrganisation(
  userId: string,
  organisationId: string,
  input: UpdateOrganisationBody,
) {
  // A stranger gets 404, a member who is not an owner gets 403.
  const membership = await assertOwner(userId, organisationId);

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.organisation.findUnique({ where: { id: organisationId } });
      if (!current) throw new NotFoundError('Business not found');

      const newPlace = input.locationId ?? current.locationId;
      const placeChanged = newPlace !== current.locationId;
      const nameChanged = input.name !== undefined && input.name !== current.name;

      if (placeChanged || nameChanged) {
        // One request at a time for the place where the business will be.
        await repository.lockPlace(tx, newPlace);
      }
      // Keeping the same place is always fine, even if it was switched off since.
      if (placeChanged) await assertVillageIsUsable(tx, newPlace);

      if (placeChanged || nameChanged) {
        const name = input.name ?? current.name;
        if (await repository.nameExistsAtPlace(tx, newPlace, name, organisationId)) {
          throw NAME_TAKEN();
        }
      }

      return tx.organisation.update({
        where: { id: organisationId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.businessType !== undefined ? { businessType: input.businessType } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(placeChanged ? { locationId: newPlace } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
    });
    return { organisation: await describeOrganisation(updated, membership.role) };
  } catch (error) {
    if (isUniqueError(error)) throw NAME_TAKEN();
    throw error;
  }
}
