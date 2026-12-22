import { describe, expect, it } from 'vitest';
import { addDays, dateToDay, dayToDate, todayInIndia } from './today';

describe('todayInIndia', () => {
  it('is still the same day at 23:59 India time (18:29 UTC)', () => {
    expect(todayInIndia(new Date('2026-12-24T18:29:59.000Z'))).toBe('2026-12-24');
  });

  it('is the next day at 00:00 India time (18:30 UTC)', () => {
    expect(todayInIndia(new Date('2026-12-24T18:30:00.000Z'))).toBe('2026-12-25');
  });

  it('is already tomorrow in India while it is still evening in UTC', () => {
    expect(todayInIndia(new Date('2026-03-01T20:00:00.000Z'))).toBe('2026-03-02');
  });

  it('crosses the year end', () => {
    expect(todayInIndia(new Date('2026-12-31T18:29:00.000Z'))).toBe('2026-12-31');
    expect(todayInIndia(new Date('2026-12-31T18:30:00.000Z'))).toBe('2027-01-01');
  });

  it('knows a leap day', () => {
    expect(todayInIndia(new Date('2028-02-28T18:30:00.000Z'))).toBe('2028-02-29');
  });
});

describe('day helpers', () => {
  it('adds days over month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-12-22', 365)).toBe('2027-12-22');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('turns a day into a date and back', () => {
    expect(dateToDay(dayToDate('2026-05-09'))).toBe('2026-05-09');
  });
});
