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

// The two groups of "My listings" (Step 2.4). Open = things that can still change or sell.
// Closed = finished. Every status is in exactly one group (a test checks it).
export const OPEN_GROUP = ['DRAFT', 'ACTIVE', 'PARTIALLY_FULFILLED'] as const;
export const CLOSED_GROUP = ['SOLD', 'EXPIRED', 'CANCELLED'] as const;
export type ListingGroup = 'open' | 'closed';
export const GROUP_STATUSES = { open: OPEN_GROUP, closed: CLOSED_GROUP } as const;

export const isClosed = (status: string) => (CLOSED_GROUP as readonly string[]).includes(status);

export function canChange(from: ListingStatus, to: ListingStatus): boolean {
  return ALLOWED[from].includes(to);
}

// A listing can be edited while it is a Draft or Active. A cancelled or finished one cannot.
export function isEditable(status: ListingStatus): boolean {
  return status === 'DRAFT' || status === 'ACTIVE';
}
