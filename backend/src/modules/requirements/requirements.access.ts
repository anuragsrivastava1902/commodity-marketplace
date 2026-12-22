import { prisma } from '../../config/prisma';
import { AppError, NotFoundError, ValidationError } from '../../utils/errors';
import { addDays, todayInIndia } from '../../utils/today';
import * as organisations from '../organisations/organisations.repository';
import * as repository from './requirements.repository';

// Who may act on a requirement: only the business that owns it. Another business, a person with
// no business and a made-up id all get the same "not found".
export const REQUIREMENT_NOT_FOUND = () => new NotFoundError('Requirement not found');

export const noBusiness = () =>
  new AppError(403, 'NO_BUSINESS', 'You need a business to post a requirement', [
    { field: 'business', code: 'NO_BUSINESS' },
  ]);

export const businessInactive = () =>
  new AppError(403, 'BUSINESS_INACTIVE', 'Your business is switched off', [
    { field: 'business', code: 'BUSINESS_INACTIVE' },
  ]);

export async function lockAndLoadOwnRequirement(tx: repository.Tx, userId: string, id: string) {
  const membership = await organisations.findMembershipOfUser(userId, tx);
  if (!membership) throw REQUIREMENT_NOT_FOUND();

  await repository.lockRequirement(tx, id);
  const requirement = await repository.findRequirement(id, tx);
  if (!requirement || requirement.organisationId !== membership.organisationId) {
    throw REQUIREMENT_NOT_FOUND();
  }
  return { requirement, organisation: membership.organisation };
}

export async function ownRequirementExists(userId: string, id: string) {
  const membership = await prisma.organisationMember.findUnique({ where: { userId } });
  if (!membership) return false;
  const row = await prisma.buyRequirement.findUnique({
    where: { id },
    select: { organisationId: true },
  });
  return row?.organisationId === membership.organisationId;
}

export const MAX_DAYS_AHEAD = 90;

// Decision 5: today or later, and at most 90 days ahead (India time). Throws 400.
export function assertValidUntil(day: string, now: Date = new Date()) {
  const today = todayInIndia(now);
  if (day < today) {
    throw new ValidationError('The date is in the past', [
      { field: 'validUntil', code: 'DATE_IN_PAST' },
    ]);
  }
  if (day > addDays(today, MAX_DAYS_AHEAD)) {
    throw new ValidationError('The date is too far away', [
      { field: 'validUntil', code: 'DATE_TOO_FAR' },
    ]);
  }
}
