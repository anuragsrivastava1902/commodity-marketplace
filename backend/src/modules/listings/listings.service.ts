import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import { AppError, ConflictError, ValidationError } from '../../utils/errors';
import { buildMeta, getPagination } from '../../utils/pagination';
import { toListing, type Viewer } from './listings.mapper';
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
import type {
  BrowseQuery,
  CreateListingBody,
  MyListingsQuery,
  UpdateListingBody,
} from './listings.schema';
import { CLOSED_GROUP, isClosed, isEditable, OPEN_GROUP } from './listingStatus';
import { isOpenForSale, openForSaleWhere } from './listings.visibility';
import { assertAvailableUntil } from './availableUntil';
import { dayToDate } from '../../utils/today';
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

type Row = NonNullable<Awaited<ReturnType<typeof repository.findListing>>>;

// Turns database rows into what we send: ONE query for all place paths of the page.
async function present(rows: Row[], viewer: Viewer) {
  const ids = [...new Set(rows.flatMap((r) => [r.locationId, r.organisation.locationId]))];
  // The closing time of closed listings: one query for the page (none when nothing is closed).
  const closedIds = rows.filter((r) => isClosed(r.status)).map((r) => r.id);
  const [paths, closedAt] = await Promise.all([
    repository.findPaths(ids),
    repository.findLastChanges(closedIds),
  ]);
  return rows.map((row) =>
    toListing(row, (id) => paths.get(id) ?? [], viewer, closedAt.get(row.id) ?? null),
  );
}

// Used after an owner changed a listing: the viewer is the owner.
export async function describeListing(id: string) {
  const row = await repository.findListing(id);
  if (!row) throw new Error(`Listing ${id} vanished`);
  const [listing] = await present([row], { loggedIn: true, organisationId: row.organisationId });
  return listing;
}

// Who is asking. No user = a visitor.
export async function viewerOf(userId: string | undefined): Promise<Viewer> {
  if (!userId) return { loggedIn: false, organisationId: null };
  const membership = await organisations.findMembershipOfUser(userId);
  return { loggedIn: true, organisationId: membership?.organisationId ?? null };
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

      if (input.availableUntil) assertAvailableUntil(input.availableUntil);

      const listing = await tx.listing.create({
        data: {
          organisationId: organisation!.id,
          commodityId: commodity.id,
          locationId,
          quantityTotal: decimal(input.quantity),
          quantityAvailable: decimal(input.quantity),
          pricePerUnit: decimal(input.pricePerUnit),
          description: input.description ?? null,
          availableUntil: input.availableUntil ? dayToDate(input.availableUntil) : null,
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
    if (input.availableUntil !== undefined) {
      if (input.availableUntil !== null) assertAvailableUntil(input.availableUntil);
      data.availableUntil = input.availableUntil === null ? null : dayToDate(input.availableUntil);
    }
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
  const viewer = { loggedIn: true, organisationId: membership.organisationId };

  // The closed group is shown by the time it was closed, so it has its own order.
  if (query.group === 'closed') {
    const where = {
      organisationId: membership.organisationId,
      status: { in: [...CLOSED_GROUP] },
      ...(query.commodityId ? { commodityId: query.commodityId } : {}),
    };
    const [ids, total] = await Promise.all([
      repository.findClosedIds(
        membership.organisationId,
        CLOSED_GROUP,
        query.commodityId,
        skip,
        take,
      ),
      prisma.listing.count({ where }),
    ]);
    const rows = await prisma.listing.findMany({
      where: { id: { in: ids } },
      include: repository.withDetails,
    });
    const ordered = ids.flatMap((id) => rows.filter((r) => r.id === id));
    return { listings: await present(ordered, viewer), meta: buildMeta({ page, pageSize }, total) };
  }

  const { items, total } = await repository.findPage(
    {
      organisationId: membership.organisationId,
      ...(query.group === 'open' ? { status: { in: [...OPEN_GROUP] } } : {}),
      ...(query.status ? { status: { in: query.status } } : {}),
      ...(query.commodityId ? { commodityId: query.commodityId } : {}),
    },
    skip,
    take,
  );

  return {
    listings: await present(items, viewer),
    meta: buildMeta({ page, pageSize }, total),
  };
}

// How many listings of my business are in each status (every status is there, also with 0).
// A person with no business gets zeros, not an error.
export async function countMyListings(userId: string) {
  const counts = {
    DRAFT: 0,
    ACTIVE: 0,
    PARTIALLY_FULFILLED: 0,
    SOLD: 0,
    EXPIRED: 0,
    CANCELLED: 0,
  };
  const membership = await organisations.findMembershipOfUser(userId);
  if (!membership) return { counts };
  const rows = await prisma.listing.groupBy({
    by: ['status'],
    where: { organisationId: membership.organisationId },
    _count: { _all: true },
  });
  for (const row of rows) counts[row.status] = row._count._all;
  return { counts };
}

// One listing. The owner business sees it in any status. Everyone else (a visitor too) sees it
// only when it is open for sale (Step 1.7). The rest is "not found", the same answer as for an id
// that does not exist, so nobody learns that a Draft or a cancelled listing exists.
export async function getListing(userId: string | undefined, id: string) {
  const row = await repository.findListing(id);
  const viewer = await viewerOf(userId);
  const mine = row !== null && viewer.organisationId === row.organisationId;
  if (!row || (!mine && !isOpenForSale(row))) throw LISTING_NOT_FOUND();
  const [listing] = await present([row], viewer);
  return { listing };
}

// The public marketplace: open listings of everybody, newest published first. Simple filters by
// commodity and by place (a listing matches when its village is inside the place).
export async function browseListings(userId: string | undefined, query: BrowseQuery) {
  const { page, pageSize } = query;
  const viewer = await viewerOf(userId);
  const { skip, take } = getPagination({ page, pageSize });

  let villages: string[] | undefined;
  if (query.locationId) {
    villages = await repository.findListingVillagesInside(query.locationId);
    if (villages.length === 0) return { listings: [], meta: buildMeta({ page, pageSize }, 0) };
  }

  const { items, total } = await repository.findPage(
    {
      ...openForSaleWhere(),
      ...(query.commodityId ? { commodityId: query.commodityId } : {}),
      ...(query.sellerId ? { organisationId: query.sellerId } : {}),
      ...(villages ? { locationId: { in: villages } } : {}),
      // Both ends are included. It is the price of ONE unit of that commodity.
      ...(query.minPrice !== undefined || query.maxPrice !== undefined
        ? {
            pricePerUnit: {
              ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
              ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
            },
          }
        : {}),
    },
    skip,
    take,
    repository.NEWEST_PUBLISHED,
  );
  return { listings: await present(items, viewer), meta: buildMeta({ page, pageSize }, total) };
}
