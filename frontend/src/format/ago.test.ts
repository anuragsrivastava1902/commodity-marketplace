import { describe, expect, it } from 'vitest';
import { timeAgo } from './ago';

const now = new Date('2026-12-26T12:00:00.000Z');
const at = (seconds: number) => new Date(now.getTime() - seconds * 1000);

describe('timeAgo', () => {
  it.each([
    [10, 'now'],
    [5 * 60, '5 minutes ago'],
    [59 * 60, '59 minutes ago'],
    [60 * 60, '1 hour ago'],
    [2 * 3600, '2 hours ago'],
    [23 * 3600, '23 hours ago'],
    [24 * 3600, 'yesterday'],
    [30 * 3600, 'yesterday'],
    [3 * 86400, '3 days ago'],
    [6 * 86400, '6 days ago'],
  ])('says %s seconds ago as "%s"', (seconds, text) => {
    expect(timeAgo(at(seconds), 'en-IN', now)).toBe(text);
  });

  it('gives a short date after a week', () => {
    expect(timeAgo(at(8 * 86400), 'en-IN', now)).toBe('18 Dec');
  });

  it('accepts a text date and works in Hindi', () => {
    expect(timeAgo(at(2 * 3600).toISOString(), 'hi-IN', now)).toMatch(/2/);
    expect(timeAgo(at(2 * 3600), 'hi-IN', now)).not.toBe(timeAgo(at(2 * 3600), 'en-IN', now));
  });
});
