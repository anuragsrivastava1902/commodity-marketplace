import type { Prisma } from '../../generated/prisma/client';

// The ONLY place that says which listings other people may see (Step 1.7, decision 3).
// A listing is "open for sale" when its status is Active (or Partly sold, which comes in Phase 3),
// its business is switched on and its commodity is switched on. Anything else is hidden from
// everyone except its owner. `isOpenForSale` and `openForSaleWhere` are the same rule, once as
// code and once as a database filter. A test keeps them equal.
export const OPEN_STATUSES = ['ACTIVE', 'PARTIALLY_FULFILLED'] as const;

export function isOpenForSale(listing: {
  status: string;
  organisation: { isActive: boolean };
  commodity: { isActive: boolean };
}) {
  return (
    (OPEN_STATUSES as readonly string[]).includes(listing.status) &&
    listing.organisation.isActive &&
    listing.commodity.isActive
  );
}

export const openForSaleWhere = {
  status: { in: [...OPEN_STATUSES] },
  organisation: { isActive: true },
  commodity: { isActive: true },
} satisfies Prisma.ListingWhereInput;
