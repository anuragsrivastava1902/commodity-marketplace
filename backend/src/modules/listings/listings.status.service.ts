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
import { canChange, type ListingStatus } from './listingStatus';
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
  ) => Promise<void>,
) {
  await prisma.$transaction(async (tx) => {
    const { listing, organisation } = await lockAndLoadOwnListing(tx, userId, id);
    if (!organisation.isActive) throw businessInactive();
    if (!canChange(listing.status, to)) throw refused(listing.status);

    if (extraChecks) await extraChecks(tx, listing);

    await tx.listing.update({
      where: { id },
      data: { status: to, ...(to === 'ACTIVE' ? { publishedAt: new Date() } : {}) },
    });
    await tx.listingEvent.create({
      data: { listingId: id, fromStatus: listing.status, toStatus: to, changedById: userId },
    });
  });
  return { listing: await describeListing(id) };
}

// Draft -> Active. The commodity must still be on, and the values must still follow today's
// rules (a draft that waited a month follows the rules of today).
export function publishListing(userId: string, id: string) {
  return changeStatus(userId, id, 'ACTIVE', async (tx, listing) => {
    if (!listing.commodity.isActive) {
      throw new ValidationError('This commodity is switched off', [
        { field: 'commodityId', code: 'COMMODITY_INACTIVE' },
      ]);
    }
    const rules = toRules(await repository.findActiveAttributes(tx, listing.commodityId));
    const checked = checkListingValues(rules, savedValuesAsInput(listing.attributes));
    if (!checked.ok) throwValueProblems(checked.problems);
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
