import type { Prisma } from '../../generated/prisma/client';
import { dateToDay, dayToDate, todayInIndia } from '../../utils/today';

// The ONLY place that says which requirements other people may see (Step 2.5, decision 8).
// A requirement is open when its status is Active, its business is on, its commodity is on, and
// its last day is today or later in India. So it disappears at midnight India time even if the
// expiry job has not run yet. `isOpenForDemand` and `openForDemandWhere` are the same rule, once
// as code and once as a database filter. A test keeps them equal.
export function isOpenForDemand(
  requirement: {
    status: string;
    validUntil: Date;
    organisation: { isActive: boolean };
    commodity: { isActive: boolean };
  },
  today: string = todayInIndia(),
) {
  return (
    requirement.status === 'ACTIVE' &&
    requirement.organisation.isActive &&
    requirement.commodity.isActive &&
    dateToDay(requirement.validUntil) >= today
  );
}

export function openForDemandWhere(today: string = todayInIndia()) {
  return {
    status: 'ACTIVE',
    organisation: { isActive: true },
    commodity: { isActive: true },
    validUntil: { gte: dayToDate(today) },
  } satisfies Prisma.BuyRequirementWhereInput;
}
