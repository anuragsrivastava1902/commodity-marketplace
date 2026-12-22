import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import { AppError, ConflictError, ValidationError } from '../../utils/errors';
import { buildMeta, getPagination } from '../../utils/pagination';
import { dayToDate } from '../../utils/today';
import { findPaths, findActiveAttributes, lockPerson } from '../listings/listings.repository';
import { toRules, throwValueProblems } from '../listings/listings.service';
import type { Viewer } from '../listings/listings.mapper';
import * as organisations from '../organisations/organisations.repository';
import { createOrganisationInTransaction } from '../organisations/organisations.service';
import { toRequirement } from './requirements.mapper';
import {
  assertValidUntil,
  businessInactive,
  lockAndLoadOwnRequirement,
  noBusiness,
} from './requirements.access';
import * as repository from './requirements.repository';
import { checkQualityRequirements, type QualityInput } from './qualityRequirements';
import type {
  CreateRequirementBody,
  MyRequirementsQuery,
  UpdateRequirementBody,
} from './requirements.schema';
import { GROUP_STATUSES, isEditable, MAX_OPEN_REQUIREMENTS } from './requirementStatus';

const decimal = (value: number) => new Prisma.Decimal(String(value));

type Row = NonNullable<Awaited<ReturnType<typeof repository.findRequirement>>>;

// Turns database rows into what we send: ONE query for all place paths of the page.
export async function present(rows: Row[], viewer: Viewer) {
  const ids = [...new Set(rows.flatMap((r) => [r.locationId, r.organisation.locationId]))];
  const paths = await findPaths(ids);
  return rows.map((row) => toRequirement(row, (id) => paths.get(id) ?? [], viewer));
}

export async function describeRequirement(id: string) {
  const row = await repository.findRequirement(id);
  if (!row) throw new Error(`Requirement ${id} vanished`);
  const [requirement] = await present([row], {
    loggedIn: true,
    organisationId: row.organisationId,
  });
  return requirement;
}

export const tooManyOpen = () =>
  new ConflictError(`A business can have at most ${MAX_OPEN_REQUIREMENTS} open requirements`, [
    { field: 'requirement', code: 'TOO_MANY_OPEN_REQUIREMENTS' },
  ]);

// The place of a requirement may be of ANY level, but it must exist and be switched on.
async function assertPlaceIsUsable(tx: repository.Tx, locationId: string) {
  const place = await tx.location.findUnique({ where: { id: locationId } });
  if (!place) {
    throw new AppError(404, 'NOT_FOUND', 'The place was not found', [
      { field: 'locationId', code: 'LOCATION_NOT_FOUND' },
    ]);
  }
  if (!place.isActive) {
    throw new ValidationError('This place is switched off', [
      { field: 'locationId', code: 'LOCATION_INACTIVE' },
    ]);
  }
}

// The commodity must exist and be switched on. Returns it.
async function usableCommodity(tx: repository.Tx, commodityId: string) {
  const commodity = await tx.commodity.findUnique({ where: { id: commodityId } });
  if (!commodity) {
    throw new AppError(404, 'NOT_FOUND', 'The commodity was not found', [
      { field: 'commodityId', code: 'COMMODITY_NOT_FOUND' },
    ]);
  }
  if (!commodity.isActive) {
    throw new ValidationError('This commodity is switched off', [
      { field: 'commodityId', code: 'COMMODITY_INACTIVE' },
    ]);
  }
  return commodity;
}

async function checkedQuality(tx: repository.Tx, commodityId: string, inputs: QualityInput[]) {
  const rules = toRules(await findActiveAttributes(tx, commodityId));
  const checked = checkQualityRequirements(rules, inputs);
  if (!checked.ok) throwValueProblems(checked.problems);
  return checked.values;
}

const qualityRows = (values: Awaited<ReturnType<typeof checkedQuality>>) =>
  values.map((v) => ({
    attributeId: v.attributeId,
    minValue: v.minValue === null ? null : decimal(v.minValue),
    maxValue: v.maxValue === null ? null : decimal(v.maxValue),
    acceptedChoices: v.acceptedChoices,
  }));

// The business problems of a new business are named business.name, business.phone...
function underBusiness(error: unknown): never {
  if (error instanceof AppError && error.details.length > 0) {
    const details = error.details.map((d) => {
      const detail = d as { field?: string; code?: string };
      const own = ['name', 'businessType', 'phone', 'locationId'].includes(detail.field ?? '');
      return { ...detail, field: own ? `business.${detail.field}` : detail.field };
    });
    throw new AppError(error.status, error.code, error.message, details);
  }
  throw error;
}

const isUniqueError = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';

// A buyer posts a requirement. It is ACTIVE at once. A person with no business sets it up with
// the first requirement (all in one transaction).
export async function createRequirement(userId: string, input: CreateRequirementBody) {
  try {
    const id = await prisma.$transaction(async (tx) => {
      await lockPerson(tx, userId);

      const membership = await organisations.findMembershipOfUser(userId, tx);
      let organisation = membership?.organisation ?? null;
      if (organisation && !organisation.isActive) throw businessInactive();
      if (!organisation && !input.business) throw noBusiness();
      const wantsNewBusiness = !organisation && input.business !== undefined;

      const commodity = await usableCommodity(tx, input.commodityId);
      await assertPlaceIsUsable(tx, input.locationId);
      assertValidUntil(input.validUntil);
      const quality = await checkedQuality(
        tx,
        commodity.id,
        (input.qualityRequirements ?? []) as QualityInput[],
      );

      if (wantsNewBusiness) {
        try {
          organisation = await createOrganisationInTransaction(tx, userId, input.business!);
        } catch (error) {
          underBusiness(error);
        }
      }
      if ((await repository.countOpen(tx, organisation!.id)) >= MAX_OPEN_REQUIREMENTS) {
        throw tooManyOpen();
      }

      const created = await tx.buyRequirement.create({
        data: {
          organisationId: organisation!.id,
          commodityId: commodity.id,
          locationId: input.locationId,
          quantity: decimal(input.quantity),
          frequency: input.frequency,
          expectedPricePerUnit:
            input.expectedPricePerUnit == null ? null : decimal(input.expectedPricePerUnit),
          description: input.description ?? null,
          validUntil: dayToDate(input.validUntil),
          attributes: { create: qualityRows(quality) },
          events: { create: { toStatus: 'ACTIVE', changedById: userId } },
        },
      });
      return created.id;
    });
    return { requirement: await describeRequirement(id) };
  } catch (error) {
    if (isUniqueError(error)) {
      throw new ConflictError('A business with this name already exists at this place', [
        { field: 'business.name', code: 'NAME_TAKEN' },
      ]);
    }
    throw error;
  }
}

// The owner business changes a requirement while it is Active or Paused. Only the fields that are
// sent change. The commodity cannot change.
export async function updateRequirement(userId: string, id: string, input: UpdateRequirementBody) {
  await prisma.$transaction(async (tx) => {
    const { requirement, organisation } = await lockAndLoadOwnRequirement(tx, userId, id);
    if (!organisation.isActive) throw businessInactive();
    if (!isEditable(requirement.status)) {
      throw new ConflictError('This requirement cannot be changed any more', [
        { field: 'status', code: 'REQUIREMENT_NOT_EDITABLE' },
      ]);
    }

    const data: Prisma.BuyRequirementUncheckedUpdateInput = {};
    if (input.quantity !== undefined) data.quantity = decimal(input.quantity);
    if (input.frequency !== undefined) data.frequency = input.frequency;
    if (input.expectedPricePerUnit !== undefined) {
      data.expectedPricePerUnit =
        input.expectedPricePerUnit === null ? null : decimal(input.expectedPricePerUnit);
    }
    if (input.description !== undefined) data.description = input.description;
    if (input.locationId !== undefined && input.locationId !== requirement.locationId) {
      await assertPlaceIsUsable(tx, input.locationId);
      data.locationId = input.locationId;
    }
    if (input.validUntil !== undefined) {
      assertValidUntil(input.validUntil);
      data.validUntil = dayToDate(input.validUntil);
    }
    if (input.qualityRequirements !== undefined) {
      const quality = await checkedQuality(
        tx,
        requirement.commodityId,
        input.qualityRequirements as QualityInput[],
      );
      await tx.buyRequirementAttribute.deleteMany({ where: { requirementId: id } });
      await tx.buyRequirementAttribute.createMany({
        data: qualityRows(quality).map((row) => ({ ...row, requirementId: id })),
      });
    }

    await tx.buyRequirement.update({ where: { id }, data });
  });
  return { requirement: await describeRequirement(id) };
}

// The requirements of the business of this person, newest first. No business = an empty list.
export async function listMyRequirements(userId: string, query: MyRequirementsQuery) {
  const { page, pageSize } = query;
  const membership = await organisations.findMembershipOfUser(userId);
  if (!membership) return { requirements: [], meta: buildMeta({ page, pageSize }, 0) };

  const { skip, take } = getPagination({ page, pageSize });
  const { items, total } = await repository.findPage(
    {
      organisationId: membership.organisationId,
      ...(query.group ? { status: { in: [...GROUP_STATUSES[query.group]] } } : {}),
      ...(query.status ? { status: { in: query.status } } : {}),
    },
    skip,
    take,
  );
  return {
    requirements: await present(items, {
      loggedIn: true,
      organisationId: membership.organisationId,
    }),
    meta: buildMeta({ page, pageSize }, total),
  };
}
