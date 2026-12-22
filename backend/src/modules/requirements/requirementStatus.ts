// The status rules of a buyer requirement. This is the ONLY place that says which change is
// allowed (like listingStatus.ts). Pure code, so it is easy to test.
//
// Active <-> Paused is done by the owner. Active or Paused -> Closed is done by the owner and is
// final. Active or Paused -> Expired is done only by the system (the expiry job). Expired ->
// Active is done only by "renew" (a new date). The service adds the "who" and the date checks.

export type RequirementStatus = 'ACTIVE' | 'PAUSED' | 'CLOSED' | 'EXPIRED';

export const REQUIREMENT_STATUSES = ['ACTIVE', 'PAUSED', 'CLOSED', 'EXPIRED'] as const;

const ALLOWED: Record<RequirementStatus, readonly RequirementStatus[]> = {
  ACTIVE: ['PAUSED', 'CLOSED', 'EXPIRED'],
  PAUSED: ['ACTIVE', 'CLOSED', 'EXPIRED'],
  CLOSED: [],
  EXPIRED: ['ACTIVE'],
};

export function canChange(from: RequirementStatus, to: RequirementStatus): boolean {
  return ALLOWED[from].includes(to);
}

// Changed by the owner while it is Active or Paused.
export function isEditable(status: RequirementStatus): boolean {
  return status === 'ACTIVE' || status === 'PAUSED';
}

// "Open" counts against the limit of 20 per business. Every status is in exactly one group.
export const OPEN_GROUP = ['ACTIVE', 'PAUSED'] as const;
export const CLOSED_GROUP = ['CLOSED', 'EXPIRED'] as const;
export type RequirementGroup = 'open' | 'closed';
export const GROUP_STATUSES = { open: OPEN_GROUP, closed: CLOSED_GROUP } as const;

export const MAX_OPEN_REQUIREMENTS = 20;
