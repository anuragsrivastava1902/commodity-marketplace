import { describe, expect, it } from 'vitest';
import {
  canChange,
  CLOSED_GROUP,
  isEditable,
  OPEN_GROUP,
  REQUIREMENT_STATUSES,
  type RequirementStatus,
} from './requirementStatus';

const ALL: readonly RequirementStatus[] = REQUIREMENT_STATUSES;

describe('canChange (all 16 pairs)', () => {
  it('allows exactly these changes', () => {
    const allowed = new Set([
      'ACTIVE>PAUSED',
      'ACTIVE>CLOSED',
      'ACTIVE>EXPIRED',
      'PAUSED>ACTIVE',
      'PAUSED>CLOSED',
      'PAUSED>EXPIRED',
      'EXPIRED>ACTIVE',
    ]);
    for (const from of ALL) {
      for (const to of ALL) {
        expect(canChange(from, to), `${from} -> ${to}`).toBe(allowed.has(`${from}>${to}`));
      }
    }
    expect(ALL.length * ALL.length).toBe(16);
  });

  it('Closed is final and nothing goes to the same status', () => {
    for (const to of ALL) expect(canChange('CLOSED', to)).toBe(false);
    for (const status of ALL) expect(canChange(status, status)).toBe(false);
  });
});

describe('isEditable and the groups', () => {
  it('only Active and Paused can be edited', () => {
    expect(ALL.filter(isEditable)).toEqual(['ACTIVE', 'PAUSED']);
  });

  it('every status is in exactly one group', () => {
    const together = [...OPEN_GROUP, ...CLOSED_GROUP];
    expect([...together].sort()).toEqual([...ALL].sort());
    expect(new Set(together).size).toBe(ALL.length);
  });
});
