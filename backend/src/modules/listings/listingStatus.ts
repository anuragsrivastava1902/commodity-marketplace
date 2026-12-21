// The status rules of a listing. This is the ONLY place that says which change is allowed.
// Pure code (no database), so it is easy to test and every endpoint uses the same rules.

export type ListingStatus =
  'DRAFT' | 'ACTIVE' | 'PARTIALLY_FULFILLED' | 'SOLD' | 'EXPIRED' | 'CANCELLED';

// Step 1.6 allows only these changes. PARTIALLY_FULFILLED and SOLD come with orders (Phase 3)
// and EXPIRED with expiry dates (Step 2.3); each of those steps adds its lines here.
// CANCELLED is final.
const ALLOWED: Record<ListingStatus, readonly ListingStatus[]> = {
  DRAFT: ['ACTIVE', 'CANCELLED'],
  ACTIVE: ['CANCELLED'],
  PARTIALLY_FULFILLED: [],
  SOLD: [],
  EXPIRED: [],
  CANCELLED: [],
};

export function canChange(from: ListingStatus, to: ListingStatus): boolean {
  return ALLOWED[from].includes(to);
}

// A listing can be edited while it is a Draft or Active. A cancelled or finished one cannot.
export function isEditable(status: ListingStatus): boolean {
  return status === 'DRAFT' || status === 'ACTIVE';
}
