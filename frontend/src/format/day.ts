// Dates without a time ("a day") are written YYYY-MM-DD, in India time (Step 2.3).

const INDIA = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// Today in India as YYYY-MM-DD (the smallest day a seller can choose).
export function todayInIndia(now: Date = new Date()): string {
  return INDIA.format(now);
}

// The India day of a moment (an ISO time), written like formatDay.
export function formatMoment(iso: string, language: string, now: Date = new Date()): string {
  return formatDay(todayInIndia(new Date(iso)), language, now);
}

// "25 Dec", or "25 Dec 2027" when the year is not this year. By language.
export function formatDay(day: string, language: string, now: Date = new Date()): string {
  const sameYear = day.slice(0, 4) === todayInIndia(now).slice(0, 4);
  // English is written day first ('25 Dec'), as in India.
  return new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
    // A day has no time: show it as it is, whatever the time zone of the phone.
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00.000Z`));
}

// The day `n` days after `day` (both YYYY-MM-DD).
export function addDays(day: string, n: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

// A requirement is open at most this many days ahead (same rule as the server).
export const MAX_REQUIREMENT_DAYS = 90;
