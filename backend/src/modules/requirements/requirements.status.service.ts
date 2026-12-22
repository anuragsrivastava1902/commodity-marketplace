import { prisma } from '../../config/prisma';
import { ConflictError } from '../../utils/errors';
import { dateToDay, dayToDate, todayInIndia } from '../../utils/today';
import {
  assertValidUntil,
  businessInactive,
  lockAndLoadOwnRequirement,
} from './requirements.access';
import { REQUIREMENT_NOT_FOUND, ownRequirementExists } from './requirements.access';
import * as repository from './requirements.repository';
import { describeRequirement, tooManyOpen } from './requirements.service';
import { MAX_OPEN_REQUIREMENTS, canChange, type RequirementStatus } from './requirementStatus';
import { toRequirementEvent } from './requirements.mapper';
import type { RenewRequirementBody } from './requirements.schema';

const refused = (current: RequirementStatus) =>
  new ConflictError('This change is not allowed for the current status', [
    { field: 'status', code: 'INVALID_STATUS_CHANGE', status: current },
  ]);

type Loaded = Awaited<ReturnType<typeof lockAndLoadOwnRequirement>>['requirement'];

// The ONE place where an owner changes a status. It takes the lock, reads the CURRENT status,
// asks the rules (requirementStatus.ts), then writes the status and its event together.
// `only` is the status the action starts from (resume is only for Paused, renew only for
// Expired, even though the rules also allow Expired -> Active).
async function changeStatus(
  userId: string,
  id: string,
  to: RequirementStatus,
  only: readonly RequirementStatus[],
  extra?: (tx: repository.Tx, requirement: Loaded) => Promise<{ validUntil?: Date } | void>,
) {
  await prisma.$transaction(async (tx) => {
    const { requirement, organisation } = await lockAndLoadOwnRequirement(tx, userId, id);
    if (!organisation.isActive) throw businessInactive();
    if (!only.includes(requirement.status) || !canChange(requirement.status, to)) {
      throw refused(requirement.status);
    }
    const more = extra ? await extra(tx, requirement) : undefined;

    await tx.buyRequirement.update({ where: { id }, data: { status: to, ...(more ?? {}) } });
    await tx.buyRequirementEvent.create({
      data: {
        requirementId: id,
        fromStatus: requirement.status,
        toStatus: to,
        changedById: userId,
      },
    });
  });
  return { requirement: await describeRequirement(id) };
}

// Active -> Paused. The date keeps running while it is paused.
export const pauseRequirement = (userId: string, id: string) =>
  changeStatus(userId, id, 'PAUSED', ['ACTIVE']);

// Paused -> Active. Refused when the date has passed (the job makes it Expired; then renew).
export const resumeRequirement = (userId: string, id: string) =>
  changeStatus(userId, id, 'ACTIVE', ['PAUSED'], async (_tx, requirement) => {
    if (dateToDay(requirement.validUntil) < todayInIndia()) {
      throw new ConflictError('The date of this requirement has passed', [
        { field: 'validUntil', code: 'DATE_IN_PAST' },
      ]);
    }
    if (!requirement.commodity.isActive) {
      throw new ConflictError('This commodity is switched off', [
        { field: 'commodityId', code: 'COMMODITY_INACTIVE' },
      ]);
    }
  });

// Active or Paused -> Closed. Final ("I found a supplier").
export const closeRequirement = (userId: string, id: string) =>
  changeStatus(userId, id, 'CLOSED', ['ACTIVE', 'PAUSED']);

// Expired -> Active with a new date. Counts against the limit of open requirements again.
export function renewRequirement(userId: string, id: string, input: RenewRequirementBody) {
  return changeStatus(userId, id, 'ACTIVE', ['EXPIRED'], async (tx, requirement) => {
    assertValidUntil(input.validUntil);
    if (!requirement.commodity.isActive) {
      throw new ConflictError('This commodity is switched off', [
        { field: 'commodityId', code: 'COMMODITY_INACTIVE' },
      ]);
    }
    if ((await repository.countOpen(tx, requirement.organisationId)) >= MAX_OPEN_REQUIREMENTS) {
      throw tooManyOpen();
    }
    return { validUntil: dayToDate(input.validUntil) };
  });
}

// The events of a requirement, oldest first. Only the owner business.
export async function getRequirementHistory(userId: string, id: string) {
  if (!(await ownRequirementExists(userId, id))) throw REQUIREMENT_NOT_FOUND();
  const events = await repository.findEvents(id);
  return { events: events.map(toRequirementEvent) };
}
