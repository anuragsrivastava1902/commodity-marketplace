import { prisma } from '../../config/prisma';
import { AppError, ConflictError, ValidationError } from '../../utils/errors';
import { findPath } from '../locations/locations.repository';
import { toOrganisation } from './organisations.mapper';
import * as repository from './organisations.repository';
import type { CreateOrganisationBody } from './organisations.schema';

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

// Reads the answer for a business and its owner row (the place path is ONE recursive query).
async function describeOrganisation(
  organisation: Parameters<typeof toOrganisation>[0] & { locationId: string },
  role: 'OWNER' | 'MEMBER',
) {
  const path = await findPath(organisation.locationId);
  return toOrganisation(organisation, role, path);
}

// A person sets up their business. The business and its owner row are saved together or not at
// all (never a business without an owner).
export async function createOrganisation(userId: string, input: CreateOrganisationBody) {
  try {
    const created = await prisma.$transaction(async (tx) => {
      // One request at a time per place, so the name check below cannot be beaten.
      await repository.lockPlace(tx, input.locationId);

      const place = await tx.location.findUnique({ where: { id: input.locationId } });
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
    });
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
