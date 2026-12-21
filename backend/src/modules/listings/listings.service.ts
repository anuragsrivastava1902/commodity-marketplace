import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import { AppError, ConflictError, ValidationError } from '../../utils/errors';
import { buildMeta, getPagination } from '../../utils/pagination';
import { findPath } from '../locations/locations.repository';
import { toListing } from './listings.mapper';
import * as organisations from '../organisations/organisations.repository';
import {
  assertVillageIsUsable,
  createOrganisationInTransaction,
} from '../organisations/organisations.service';
import {
  businessInactive,
  LISTING_NOT_FOUND,
  lockAndLoadOwnListing,
  noBusiness,
} from './listings.access';
import * as repository from './listings.repository';
import type { CreateListingBody, MyListingsQuery, UpdateListingBody } from './listings.schema';
import { isEditable } from './listingStatus';
import {
  checkListingValues,
  type AttributeRule,
  type ValueInput,
  type ValueProblem,
} from './listingValues';

type Rule = Awaited<ReturnType<typeof repository.findActiveAttributes>>[number];

// The rules of the attributes, in the shape the checker wants.
export function toRules(attributes: Rule[]): AttributeRule[] {
  return attributes.map((a) => ({
    id: a.id,
    key: a.key,
    type: a.type,
    isRequired: a.isRequired,
    min: a.min === null ? null : a.min.toNumber(),
    max: a.max === null ? null : a.max.toNumber(),
    options: a.type === 'CHOICE' ? ((a.options as { value: string }[] | null) ?? []) : null,
  }));
}

// All problems together, in the standard shape.
export function throwValueProblems(problems: ValueProblem[]): never {
  throw new ValidationError('Some values are not valid', problems);
}

// Reads the saved values of the SWITCHED-ON attributes back into the form the checker wants, so
// that old values are checked again with the rules of today (decision 10 of Step 1.6).
export function savedValuesAsInput(
  saved: {
    numberValue: Prisma.Decimal | null;
    choiceValue: string | null;
    attribute: { key: string; isActive: boolean };
  }[],
): ValueInput[] {
  return saved
    .filter((v) => v.attribute.isActive)
    .map((v) => ({
      key: v.attribute.key,
      value: v.numberValue !== null ? v.numberValue.toNumber() : v.choiceValue,
    }));
}

export async function describeListing(id: string) {
  const row = await repository.findListing(id);
  if (!row) throw new Error(`Listing ${id} vanished`);
  return toListing(row, await findPath(row.locationId));
}

const decimal = (value: number) => new Prisma.Decimal(String(value));

// The business problems of a new business are named business.name, business.phone...
function underBusiness(error: unknown): never {
  if (error instanceof AppError && error.details.length > 0) {
    const details = error.details.map((d) => {
      const detail = d as { field?: string; code?: string };
      const own = ['name', 'businessType', 'phone'].includes(detail.field ?? '');
      return { ...detail, field: own ? `business.${detail.field}` : detail.field };
    });
    throw new AppError(error.status, error.code, error.message, details);
  }
  throw error;
}

const isUniqueError = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';

// A seller posts stock. The listing is saved as a DRAFT. A person with no business sets it up
// with the first listing (everything in one transaction: no business is left behind when the
// listing fails).
export async function createListing(userId: string, input: CreateListingBody) {
  try {
    const id = await prisma.$transaction(async (tx) => {
      // The same person twice at once: the second waits and then sees the business of the first.
      await repository.lockPerson(tx, userId);

      const membership = await organisations.findMembershipOfUser(userId, tx);
      let organisation = membership?.organisation ?? null;
      if (organisation && !organisation.isActive) throw businessInactive();
      if (!organisation && !input.business) {
        throw noBusiness();
      }
      const wantsNewBusiness = !organisation && input.business !== undefined;

      // The checks. Every problem that can be found together is returned together.
      const commodity = await tx.commodity.findUnique({ where: { id: input.commodityId } });
      if (!commodity) {
        throw new AppError(404, 'NOT_FOUND', 'The commodity was not found', [
          { field: 'commodityId', code: 'COMMODITY_NOT_FOUND' },
        ]);
      }
      if (!commodity.isActive) {
        throw new ValidationError('This commodity is switched off', [
          { field: 'commodityId', code: 'COMMODITY_INACTIVE' },
        ]);
      }

      const locationId = input.locationId ?? organisation?.locationId;
      if (!locationId) {
        throw new ValidationError('Choose the village of the stock', [
          { field: 'locationId', code: 'REQUIRED' },
        ]);
      }
      await assertVillageIsUsable(tx, locationId);

      const rules = toRules(await repository.findActiveAttributes(tx, commodity.id));
      const checked = checkListingValues(rules, (input.attributes ?? []) as ValueInput[]);
      if (!checked.ok) throwValueProblems(checked.problems);

      if (wantsNewBusiness) {
        try {
          organisation = await createOrganisationInTransaction(tx, userId, {
            ...input.business!,
            locationId,
          });
        } catch (error) {
          underBusiness(error);
        }
      }

      const listing = await tx.listing.create({
        data: {
          organisationId: organisation!.id,
          commodityId: commodity.id,
          locationId,
          quantityTotal: decimal(input.quantity),
          quantityAvailable: decimal(input.quantity),
          pricePerUnit: decimal(input.pricePerUnit),
          description: input.description ?? null,
          attributes: {
            create: checked.values.map((v) => ({
              attributeId: v.attributeId,
              numberValue: v.numberValue === null ? null : decimal(v.numberValue),
              choiceValue: v.choiceValue,
            })),
          },
          events: { create: { toStatus: 'DRAFT', changedById: userId } },
        },
      });
      return listing.id;
    });
    return { listing: await describeListing(id) };
  } catch (error) {
    if (isUniqueError(error)) {
      throw new ConflictError('A business with this name already exists at this place', [
        { field: 'business.name', code: 'NAME_TAKEN' },
      ]);
    }
    throw error;
  }
}

// The owner business changes a listing. Only the fields that are sent change.
export async function updateListing(userId: string, id: string, input: UpdateListingBody) {
  await prisma.$transaction(async (tx) => {
    const { listing, organisation } = await lockAndLoadOwnListing(tx, userId, id);
    if (!organisation.isActive) throw businessInactive();

    if (!isEditable(listing.status)) {
      throw new ConflictError('This listing cannot be changed any more', [
        { field: 'status', code: 'LISTING_NOT_EDITABLE' },
      ]);
    }

    const data: Prisma.ListingUncheckedUpdateInput = {};

    // Quantity: never below what is already sold. The available quantity moves with the total.
    if (input.quantity !== undefined) {
      const sold = listing.quantityTotal.minus(listing.quantityAvailable);
      const total = decimal(input.quantity);
      if (total.lessThan(sold)) {
        throw new ValidationError('The quantity is below what is already sold', [
          { field: 'quantity', code: 'QUANTITY_BELOW_SOLD' },
        ]);
      }
      data.quantityTotal = total;
      data.quantityAvailable = total.minus(sold);
    }
    if (input.pricePerUnit !== undefined) data.pricePerUnit = decimal(input.pricePerUnit);
    if (input.description !== undefined) data.description = input.description;
    // Keeping the same village is always fine, even if it was switched off since.
    if (input.locationId !== undefined && input.locationId !== listing.locationId) {
      await assertVillageIsUsable(tx, input.locationId);
      data.locationId = input.locationId;
    }

    // Decision 10: when a listing is edited, ALL its values are checked again with today's rules
    // (the new list when one is sent, else the saved one). Values of attributes that were
    // switched off are not touched.
    const activeAttributes = await repository.findActiveAttributes(tx, listing.commodityId);
    const values =
      input.attributes !== undefined
        ? (input.attributes as ValueInput[])
        : savedValuesAsInput(listing.attributes);
    const checked = checkListingValues(toRules(activeAttributes), values);
    if (!checked.ok) throwValueProblems(checked.problems);

    if (input.attributes !== undefined) {
      await tx.listingAttribute.deleteMany({
        where: { listingId: id, attributeId: { in: activeAttributes.map((a) => a.id) } },
      });
      await tx.listingAttribute.createMany({
        data: checked.values.map((v) => ({
          listingId: id,
          attributeId: v.attributeId,
          numberValue: v.numberValue === null ? null : decimal(v.numberValue),
          choiceValue: v.choiceValue,
        })),
      });
    }

    await tx.listing.update({ where: { id }, data });
  });
  return { listing: await describeListing(id) };
}

// ---------- Reading ----------

// The listings of the business of this person, newest first. A person with no business gets an
// empty list (a normal state: "nothing posted yet"), not an error.
export async function listMyListings(userId: string, query: MyListingsQuery) {
  const { page, pageSize } = query;
  const membership = await organisations.findMembershipOfUser(userId);
  if (!membership) return { listings: [], meta: buildMeta({ page, pageSize }, 0) };

  const { skip, take } = getPagination({ page, pageSize });
  const { items, total } = await repository.findPage(
    {
      organisationId: membership.organisationId,
      ...(query.status ? { status: { in: query.status } } : {}),
      ...(query.commodityId ? { commodityId: query.commodityId } : {}),
    },
    skip,
    take,
  );
  const paths = await repository.findPaths([...new Set(items.map((item) => item.locationId))]);

  return {
    listings: items.map((item) => toListing(item, paths.get(item.locationId) ?? [])),
    meta: buildMeta({ page, pageSize }, total),
  };
}

// One listing. For now only the business that owns it can read it (Step 1.7 will open Active
// listings to everybody: that rule will be added HERE, in one place). Everyone else gets 404.
export async function getListing(userId: string, id: string) {
  const row = await repository.findListing(id);
  const membership = await organisations.findMembershipOfUser(userId);
  if (!row || !membership || row.organisationId !== membership.organisationId) {
    throw LISTING_NOT_FOUND();
  }
  return { listing: toListing(row, await findPath(row.locationId)) };
}
