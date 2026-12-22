import { prisma } from '../config/prisma';
import { dayToDate, todayInIndia } from '../utils/today';

// Marks every Active or Paused requirement whose last day has passed as Expired, and writes one
// event for each (changed by "the system": no user). A paused requirement keeps its date running.
// The public list already hides such a requirement at midnight India time; this job only tidies
// the status. Safe to run twice or on two servers at once (FOR UPDATE SKIP LOCKED in ONE
// statement, events in the same transaction). Returns how many were expired.
export async function expireRequirements(now: Date = new Date()): Promise<number> {
  const today = dayToDate(todayInIndia(now));

  return prisma.$transaction(async (tx) => {
    const changed = await tx.$queryRaw<{ id: string; fromStatus: string }[]>`
      WITH due AS (
        SELECT id, status FROM buy_requirements
        WHERE status::text IN ('ACTIVE', 'PAUSED') AND "validUntil" < ${today}::date
        FOR UPDATE SKIP LOCKED
      )
      UPDATE buy_requirements r SET status = 'EXPIRED', "updatedAt" = now()
      FROM due WHERE r.id = due.id
      RETURNING r.id, due.status::text AS "fromStatus"
    `;
    if (changed.length > 0) {
      await tx.buyRequirementEvent.createMany({
        data: changed.map((row) => ({
          requirementId: row.id,
          fromStatus: row.fromStatus as 'ACTIVE' | 'PAUSED',
          toStatus: 'EXPIRED' as const,
          changedById: null,
        })),
      });
    }
    return changed.length;
  });
}
