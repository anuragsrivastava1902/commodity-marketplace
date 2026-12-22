import type { Prisma } from '../../generated/prisma/client';
import { dateToDay, dayToDate, todayInIndia } from '../../utils/today';

// The ONLY place that says which listings other people may see (Step 1.7, decision 3).
// A listing is "open for sale" when its status is Active (or Partly sold, which comes in Phase 3),
// its business is switched on, its commodity is switched on, and its end date (if it has one) is
// not before today in India (Step 2.3). So a listing disappears at midnight India time even if
// the job that marks it Expired has not run yet. Anything else is hidden from everyone except
// its owner. `isOpenForSale` and `openForSaleWhere` are the same rule, once as code and once as
// a database filter. A test keeps them equal.
export const OPEN_STATUSES = ['ACTIVE', 'PARTIALLY_FULFILLED'] as const;

export function isOpenForSale(
  listing: {
    status: string;
    availableUntil: Date | null;
    organisation: { isActive: boolean };
    commodity: { isActive: boolean };
  },
  today: string = todayInIndia(),
) {
  return (
    (OPEN_STATUSES as readonly string[]).includes(listing.status) &&
    listing.organisation.isActive &&
    listing.commodity.isActive &&
    (listing.availableUntil === null || dateToDay(listing.availableUntil) >= today)
  );
}

export function openForSaleWhere(today: string = todayInIndia()) {
  return {
    status: { in: [...OPEN_STATUSES] },
    organisation: { isActive: true },
    commodity: { isActive: true },
    OR: [{ availableUntil: null }, { availableUntil: { gte: dayToDate(today) } }],
  } satisfies Prisma.ListingWhereInput;
}
