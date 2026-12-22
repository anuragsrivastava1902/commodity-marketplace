import { ValidationError } from '../../utils/errors';
import { addDays, todayInIndia } from '../../utils/today';

export const MAX_DAYS_AHEAD = 365;

// Is this text a real calendar day (not 2026-02-30)?
export function isRealDay(text: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

// Decision 3: today or later, and at most 365 days ahead (India time). Throws 400.
export function assertAvailableUntil(day: string, now: Date = new Date()) {
  const today = todayInIndia(now);
  if (day < today) {
    throw new ValidationError('The date is in the past', [
      { field: 'availableUntil', code: 'DATE_IN_PAST' },
    ]);
  }
  if (day > addDays(today, MAX_DAYS_AHEAD)) {
    throw new ValidationError('The date is too far away', [
      { field: 'availableUntil', code: 'DATE_TOO_FAR' },
    ]);
  }
}
