import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDays, formatDay, todayInIndia } from './day';

const NOW = new Date('2026-12-22T10:00:00.000Z');
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('todayInIndia', () => {
  it('changes the day at 00:00 India time (18:30 UTC)', () => {
    expect(todayInIndia(new Date('2026-12-24T18:29:59.000Z'))).toBe('2026-12-24');
    expect(todayInIndia(new Date('2026-12-24T18:30:00.000Z'))).toBe('2026-12-25');
  });
});

describe('formatDay', () => {
  it('writes the day first in English and leaves the year out for this year', () => {
    expect(formatDay('2026-12-25', 'en', NOW)).toBe('25 Dec');
  });

  it('adds the year for another year', () => {
    expect(formatDay('2027-01-05', 'en', NOW)).toBe('5 Jan 2027');
  });

  it('writes Hindi month names', () => {
    expect(formatDay('2026-03-05', 'hi', NOW)).toMatch(/५|5/);
    expect(formatDay('2026-03-05', 'hi', NOW)).not.toMatch(/Mar/);
  });

  it('shows the same day whatever the time zone of the phone is', () => {
    for (const zone of ['America/Los_Angeles', 'Pacific/Kiritimati', 'Asia/Kolkata', 'UTC']) {
      vi.stubEnv('TZ', zone);
      expect(formatDay('2026-12-25', 'en', NOW), zone).toBe('25 Dec');
    }
  });
});

describe('addDays', () => {
  it('adds days across months and years', () => {
    expect(addDays('2026-12-22', 0)).toBe('2026-12-22');
    expect(addDays('2026-12-22', 10)).toBe('2027-01-01');
    expect(addDays('2027-02-27', 2)).toBe('2027-03-01');
    expect(addDays('2026-12-22', 90)).toBe('2027-03-22');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });
});
