// The status rules of a listing. This is the ONLY place that says which change is allowed.
// Pure code (no database), so it is easy to test and every endpoint uses the same rules.

export type ListingStatus =
  'DRAFT' | 'ACTIVE' | 'PARTIALLY_FULFILLED' | 'SOLD' | 'EXPIRED' | 'CANCELLED';

// PARTIALLY_FULFILLED and SOLD come with orders (Phase 3); that step adds its lines here.
// ACTIVE/PARTIALLY_FULFILLED -> EXPIRED is done by the system only (the expiry job).
// EXPIRED -> ACTIVE is done only by "renew" (publish refuses it, see the status service).
// CANCELLED is final.
const ALLOWED: Record<ListingStatus, readonly ListingStatus[]> = {
  DRAFT: ['ACTIVE', 'CANCELLED'],
  ACTIVE: ['CANCELLED', 'EXPIRED'],
  PARTIALLY_FULFILLED: ['EXPIRED'],
  SOLD: [],
  EXPIRED: ['ACTIVE'],
  CANCELLED: [],
};

export function canChange(from: ListingStatus, to: ListingStatus): boolean {
  return ALLOWED[from].includes(to);
}

// A listing can be edited while it is a Draft or Active. A cancelled or finished one cannot.
export function isEditable(status: ListingStatus): boolean {
  return status === 'DRAFT' || status === 'ACTIVE';
}
