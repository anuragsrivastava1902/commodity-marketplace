import { prisma } from '../../config/prisma';
import { AppError, NotFoundError } from '../../utils/errors';
import * as organisations from '../organisations/organisations.repository';
import * as repository from './listings.repository';

// Who may act on a listing. A listing belongs to a business. For now a person has one business,
// found from the login. A person who has no business, and a person from another business, get
// the same "not found" as for an id that does not exist, so nobody can find out which ids exist.
export const LISTING_NOT_FOUND = () => new NotFoundError('Listing not found');

export const noBusiness = () =>
  new AppError(403, 'NO_BUSINESS', 'You need a business to post stock', [
    { field: 'business', code: 'NO_BUSINESS' },
  ]);

export const businessInactive = () =>
  new AppError(403, 'BUSINESS_INACTIVE', 'Your business is switched off', [
    { field: 'business', code: 'BUSINESS_INACTIVE' },
  ]);

// Inside a transaction: takes the lock on the listing, reads it, and checks that it belongs to
// the business of this person. The lock stays until the transaction ends, so the status that is
// read here cannot change under us.
export async function lockAndLoadOwnListing(tx: repository.Tx, userId: string, id: string) {
  const membership = await organisations.findMembershipOfUser(userId, tx);
  if (!membership) throw LISTING_NOT_FOUND();

  await repository.lockListing(tx, id);
  const listing = await tx.listing.findUnique({ where: { id }, include: repository.withDetails });
  if (!listing || listing.organisationId !== membership.organisationId) {
    throw LISTING_NOT_FOUND();
  }
  return { listing, organisation: membership.organisation };
}

// Outside a transaction (reading only).
export async function ownListingExists(userId: string, id: string) {
  const membership = await prisma.organisationMember.findUnique({ where: { userId } });
  if (!membership) return false;
  const listing = await prisma.listing.findUnique({
    where: { id },
    select: { organisationId: true },
  });
  return listing?.organisationId === membership.organisationId;
}
