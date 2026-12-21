import { prisma } from '../../config/prisma';
import type { Prisma } from '../../generated/prisma/client';
import { ConflictError, NotFoundError, ValidationError } from '../../utils/errors';
import { typeProblems } from './attributeRules';
import { toAttribute } from './commodities.mapper';
import * as repository from './commodities.repository';
import type { CreateAttributeBody, UpdateAttributeBody } from './commodities.schema';

const taken = (field: string, code: string, what: string) =>
  new ConflictError(`This ${what} is already used for this commodity`, [{ field, code }]);

function isUniqueError(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

// A Hindi label that is empty or null is left out.
const cleanOptions = (options: NonNullable<CreateAttributeBody['options']>) =>
  options.map((o) => ({
    value: o.value,
    label: o.label,
    ...(o.labelHi ? { labelHi: o.labelHi } : {}),
  }));

// Is there another attribute of this commodity with this key or name (name: letter case ignored)?
async function exists(
  tx: repository.Tx,
  commodityId: string,
  field: 'key' | 'name',
  value: string,
  exceptId?: string,
) {
  const found = await tx.commodityAttribute.findFirst({
    where: {
      commodityId,
      [field]: field === 'key' ? value : { equals: value, mode: 'insensitive' },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  return found !== null;
}

// The attribute must belong to THAT commodity, else 404 (nothing leaks across commodities).
async function findOwn(tx: repository.Tx, commodityId: string, attributeId: string) {
  const commodity = await tx.commodity.findUnique({ where: { id: commodityId } });
  if (!commodity) throw new NotFoundError('Commodity not found');
  const attribute = await tx.commodityAttribute.findUnique({ where: { id: attributeId } });
  if (!attribute || attribute.commodityId !== commodityId) {
    throw new NotFoundError('Attribute not found');
  }
  return attribute;
}

export async function createAttribute(commodityId: string, input: CreateAttributeBody) {
  try {
    return await prisma.$transaction(async (tx) => {
      // Adding to a switched-off commodity is allowed (an admin may prepare it).
      const commodity = await tx.commodity.findUnique({ where: { id: commodityId } });
      if (!commodity) throw new NotFoundError('Commodity not found');

      await repository.lock(tx, `attributes:${commodityId}`);
      if (await exists(tx, commodityId, 'key', input.key)) {
        throw taken('key', 'KEY_TAKEN', 'key');
      }
      if (await exists(tx, commodityId, 'name', input.name)) {
        throw taken('name', 'NAME_TAKEN', 'name');
      }

      // Without a sortOrder the new attribute goes to the end.
      let sortOrder = input.sortOrder;
      if (sortOrder === undefined) {
        const last = await tx.commodityAttribute.aggregate({
          where: { commodityId },
          _max: { sortOrder: true },
        });
        sortOrder = (last._max.sortOrder ?? 0) + 1;
      }

      const attribute = await tx.commodityAttribute.create({
        data: {
          commodityId,
          key: input.key,
          name: input.name,
          nameHi: input.nameHi ?? null,
          type: input.type,
          unitLabel: input.unitLabel ?? null,
          isRequired: input.isRequired ?? false,
          min: input.min ?? null,
          max: input.max ?? null,
          options: input.options ? cleanOptions(input.options) : undefined,
          sortOrder,
        },
      });
      return { attribute: toAttribute(attribute) };
    });
  } catch (error) {
    if (isUniqueError(error)) throw await uniqueProblem(commodityId, input.key);
    throw error;
  }
}

async function uniqueProblem(commodityId: string, key: string) {
  const byKey = await prisma.commodityAttribute.findUnique({
    where: { commodityId_key: { commodityId, key } },
    select: { id: true },
  });
  return byKey ? taken('key', 'KEY_TAKEN', 'key') : taken('name', 'NAME_TAKEN', 'name');
}

// Only the fields below can change. The `key` and the `type` never change.
export async function updateAttribute(
  commodityId: string,
  attributeId: string,
  input: UpdateAttributeBody,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const current = await findOwn(tx, commodityId, attributeId);
      await repository.lock(tx, `attributes:${commodityId}`);

      // The rules that depend on the saved type, and the range after the change.
      const problems = typeProblems(current.type, input, false);
      const min = input.min !== undefined ? input.min : current.min?.toNumber();
      const max = input.max !== undefined ? input.max : current.max?.toNumber();
      if (!problems.length && min != null && max != null && min > max) {
        // (When both were sent, the schema already said so.)
        if (input.min === undefined || input.max === undefined) {
          problems.push({ field: input.min !== undefined ? 'min' : 'max', code: 'MIN_ABOVE_MAX' });
        }
      }
      if (problems.length) {
        throw new ValidationError('Some values are not valid', problems);
      }

      if (input.name !== undefined && input.name !== current.name) {
        if (await exists(tx, commodityId, 'name', input.name, attributeId)) {
          throw taken('name', 'NAME_TAKEN', 'name');
        }
      }

      const data: Prisma.CommodityAttributeUpdateInput = {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.nameHi !== undefined ? { nameHi: input.nameHi } : {}),
        ...(input.unitLabel !== undefined ? { unitLabel: input.unitLabel } : {}),
        ...(input.isRequired !== undefined ? { isRequired: input.isRequired } : {}),
        ...(input.min !== undefined ? { min: input.min } : {}),
        ...(input.max !== undefined ? { max: input.max } : {}),
        ...(input.options !== undefined ? { options: cleanOptions(input.options) } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      };
      const attribute = await tx.commodityAttribute.update({ where: { id: attributeId }, data });
      return { attribute: toAttribute(attribute) };
    });
  } catch (error) {
    if (isUniqueError(error)) throw taken('name', 'NAME_TAKEN', 'name');
    throw error;
  }
}
