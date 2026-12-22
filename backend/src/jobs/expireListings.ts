import { prisma } from '../config/prisma';
import { OPEN_STATUSES } from '../modules/listings/listings.visibility';
import { dayToDate, todayInIndia } from '../utils/today';

// Marks every Active or Partly sold listing whose end date has passed as Expired, and writes one
// event for each (changed by "the system": no user). The marketplace already hides such a
// listing at midnight India time; this job only tidies the status.
//
// Safe to run twice, or on two servers at once: ONE statement picks the rows with FOR UPDATE
// SKIP LOCKED and changes them, so a row is changed by one run only. The events are written in
// the same transaction. Returns how many listings were expired.
export async function expireListings(now: Date = new Date()): Promise<number> {
  const today = dayToDate(todayInIndia(now));
  const open = [...OPEN_STATUSES];

  return prisma.$transaction(async (tx) => {
    const changed = await tx.$queryRaw<{ id: string; fromStatus: string }[]>`
      WITH due AS (
        SELECT id, status FROM listings
        WHERE status::text = ANY(${open}) AND "availableUntil" < ${today}::date
        FOR UPDATE SKIP LOCKED
      )
      UPDATE listings l SET status = 'EXPIRED', "updatedAt" = now()
      FROM due WHERE l.id = due.id
      RETURNING l.id, due.status::text AS "fromStatus"
    `;
    if (changed.length > 0) {
      await tx.listingEvent.createMany({
        data: changed.map((row) => ({
          listingId: row.id,
          fromStatus: row.fromStatus as 'ACTIVE' | 'PARTIALLY_FULFILLED',
          toStatus: 'EXPIRED' as const,
          changedById: null,
        })),
      });
    }
    return changed.length;
  });
}
