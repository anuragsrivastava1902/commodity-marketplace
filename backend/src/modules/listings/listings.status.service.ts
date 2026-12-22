import { prisma } from '../../config/prisma';
import { ConflictError, ValidationError } from '../../utils/errors';
import {
  businessInactive,
  lockAndLoadOwnListing,
  ownListingExists,
  LISTING_NOT_FOUND,
} from './listings.access';
import { toEvent } from './listings.mapper';
import * as repository from './listings.repository';
import {
  describeListing,
  savedValuesAsInput,
  throwValueProblems,
  toRules,
} from './listings.service';
import { assertAvailableUntil } from './availableUntil';
import type { RenewListingBody } from './listings.schema';
import { canChange, type ListingStatus } from './listingStatus';
import { dateToDay, dayToDate } from '../../utils/today';
import { checkListingValues } from './listingValues';

const refused = (current: ListingStatus) =>
  new ConflictError('This change is not allowed for the current status', [
    { field: 'status', code: 'INVALID_STATUS_CHANGE', status: current },
  ]);

// The ONE place where a status is written. It takes the lock on the listing, reads the CURRENT
// status, asks the rules (listingStatus.ts), then writes the status and its event together.
async function changeStatus(
  userId: string,
  id: string,
  to: ListingStatus,
  extraChecks?: (
    tx: repository.Tx,
    listing: Awaited<ReturnType<typeof lockAndLoadOwnListing>>['listing'],
  ) => Promise<{ availableUntil?: Date } | void>,
) {
  await prisma.$transaction(async (tx) => {
    const { listing, organisation } = await lockAndLoadOwnListing(tx, userId, id);
    if (!organisation.isActive) throw businessInactive();
    if (!canChange(listing.status, to)) throw refused(listing.status);

    const extra = extraChecks ? await extraChecks(tx, listing) : undefined;

    await tx.listing.update({
      where: { id },
      data: {
        status: to,
        ...(to === 'ACTIVE' ? { publishedAt: new Date() } : {}),
        ...(extra ?? {}),
      },
    });
    await tx.listingEvent.create({
      data: { listingId: id, fromStatus: listing.status, toStatus: to, changedById: userId },
    });
  });
  return { listing: await describeListing(id) };
}

type Loaded = Awaited<ReturnType<typeof lockAndLoadOwnListing>>['listing'];

async function checkLikePublish(tx: repository.Tx, listing: Loaded) {
  if (!listing.commodity.isActive) {
    throw new ValidationError('This commodity is switched off', [
      { field: 'commodityId', code: 'COMMODITY_INACTIVE' },
    ]);
  }
  const rules = toRules(await repository.findActiveAttributes(tx, listing.commodityId));
  const checked = checkListingValues(rules, savedValuesAsInput(listing.attributes));
  if (!checked.ok) throwValueProblems(checked.problems);
}

// Draft -> Active. The commodity must still be on, and the values must still follow today's
// rules (a draft that waited a month follows the rules of today).
export function publishListing(userId: string, id: string) {
  return changeStatus(userId, id, 'ACTIVE', async (tx, listing) => {
    // An Expired listing goes back only through "renew".
    if (listing.status !== 'DRAFT') throw refused(listing.status);
    // A date that passed while the draft waited must be changed first.
    if (listing.availableUntil) assertAvailableUntil(dateToDay(listing.availableUntil));
    await checkLikePublish(tx, listing);
  });
}

// Expired -> Active with a new date. Same checks as publish: the commodity must be on and the
// values must follow today's rules. The listing is "new" again in the marketplace.
export function renewListing(userId: string, id: string, input: RenewListingBody) {
  return changeStatus(userId, id, 'ACTIVE', async (tx, listing) => {
    if (listing.status !== 'EXPIRED') throw refused(listing.status);
    assertAvailableUntil(input.availableUntil);
    await checkLikePublish(tx, listing);
    return { availableUntil: dayToDate(input.availableUntil) };
  });
}

// Draft or Active -> Cancelled. Cancelled is final.
export function cancelListing(userId: string, id: string) {
  return changeStatus(userId, id, 'CANCELLED');
}

// The events of a listing, oldest first. Only the owner business.
export async function getHistory(userId: string, id: string) {
  if (!(await ownListingExists(userId, id))) throw LISTING_NOT_FOUND();
  const events = await prisma.listingEvent.findMany({
    where: { listingId: id },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: { changedBy: { select: { id: true, name: true } } },
  });
  return { events: events.map(toEvent) };
}
