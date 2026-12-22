// "Today" for the marketplace is the date in India (Asia/Kolkata, UTC+5:30, no daylight saving).
// This is the ONLY place that says what today is. Dates are written as YYYY-MM-DD.
const FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function todayInIndia(now: Date = new Date()): string {
  return FORMAT.format(now);
}

// A day (YYYY-MM-DD) as the value the database stores for a DATE column (midnight UTC).
export const dayToDate = (day: string) => new Date(`${day}T00:00:00.000Z`);

export const dateToDay = (date: Date) => date.toISOString().slice(0, 10);

// `day` plus `count` days, as YYYY-MM-DD.
export function addDays(day: string, count: number): string {
  const date = dayToDate(day);
  date.setUTCDate(date.getUTCDate() + count);
  return dateToDay(date);
}
