import { prisma } from '../../config/prisma';
import { AppError, ConflictError, NotFoundError, ValidationError } from '../../utils/errors';
import { toCommodity, toUnit } from './commodities.mapper';
import * as repository from './commodities.repository';
import type {
  CreateCommodityBody,
  CreateUnitBody,
  UpdateCommodityBody,
  UpdateUnitBody,
} from './commodities.schema';

const taken = (what: string, field: string, code: string) =>
  new ConflictError(`${what} is already used`, [{ field, code }]);

const NAME_TAKEN = (what: string) => taken(`This ${what} name`, 'name', 'NAME_TAKEN');

function isUniqueError(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

// ---------- Units ----------

export async function createUnit(input: CreateUnitBody) {
  try {
    return await prisma.$transaction(async (tx) => {
      await repository.lock(tx, 'units');
      if (await repository.unitFieldExists(tx, 'name', input.name)) throw NAME_TAKEN('unit');
      if (await repository.unitFieldExists(tx, 'symbol', input.symbol)) {
        throw taken('This symbol', 'symbol', 'SYMBOL_TAKEN');
      }
      const unit = await tx.unit.create({
        data: { name: input.name, nameHi: input.nameHi ?? null, symbol: input.symbol },
      });
      return { unit: toUnit(unit) };
    });
  } catch (error) {
    if (isUniqueError(error)) throw NAME_TAKEN('unit');
    throw error;
  }
}

export async function updateUnit(id: string, input: UpdateUnitBody) {
  try {
    return await prisma.$transaction(async (tx) => {
      await repository.lock(tx, 'units');
      // The exclusive row lock waits for a commodity that is being given this unit right now.
      if (!(await repository.lockUnitRow(tx, id, 'exclusive'))) {
        throw new NotFoundError('Unit not found');
      }
      const current = await tx.unit.findUniqueOrThrow({ where: { id } });

      if (input.name !== undefined && input.name !== current.name) {
        if (await repository.unitFieldExists(tx, 'name', input.name, id)) throw NAME_TAKEN('unit');
      }
      if (input.symbol !== undefined && input.symbol !== current.symbol) {
        if (await repository.unitFieldExists(tx, 'symbol', input.symbol, id)) {
          throw taken('This symbol', 'symbol', 'SYMBOL_TAKEN');
        }
      }
      if (input.isActive === false && current.isActive) {
        const using = await tx.commodity.count({ where: { unitId: id, isActive: true } });
        if (using > 0) {
          throw new ConflictError('An active commodity still uses this unit', [
            { field: 'isActive', code: 'UNIT_IN_USE' },
          ]);
        }
      }

      const unit = await tx.unit.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.nameHi !== undefined ? { nameHi: input.nameHi } : {}),
          ...(input.symbol !== undefined ? { symbol: input.symbol } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
      return { unit: toUnit(unit) };
    });
  } catch (error) {
    if (isUniqueError(error)) throw NAME_TAKEN('unit');
    throw error;
  }
}

// ---------- Commodities ----------

// The unit must exist and be switched on. The row is locked so it cannot be switched off before
// this transaction ends.
async function assertUnitIsUsable(tx: repository.Tx, unitId: string) {
  if (!(await repository.lockUnitRow(tx, unitId, 'share'))) {
    throw new AppError(404, 'NOT_FOUND', 'The unit was not found', [
      { field: 'unitId', code: 'UNIT_NOT_FOUND' },
    ]);
  }
  const unit = await tx.unit.findUniqueOrThrow({ where: { id: unitId } });
  if (!unit.isActive) {
    throw new ValidationError('This unit is switched off', [
      { field: 'unitId', code: 'UNIT_INACTIVE' },
    ]);
  }
}

async function answer(id: string) {
  // An admin sees everything, so the answer has all attributes (also switched-off ones).
  const commodity = await repository.findCommodityById(id, true);
  return { commodity: toCommodity(commodity!) };
}

export async function createCommodity(input: CreateCommodityBody) {
  try {
    const id = await prisma.$transaction(async (tx) => {
      await repository.lock(tx, 'commodities');
      if (await repository.commodityFieldExists(tx, 'code', input.code)) {
        throw taken('This code', 'code', 'CODE_TAKEN');
      }
      if (await repository.commodityFieldExists(tx, 'name', input.name)) {
        throw NAME_TAKEN('commodity');
      }
      await assertUnitIsUsable(tx, input.unitId);

      const created = await tx.commodity.create({
        data: {
          code: input.code,
          name: input.name,
          nameHi: input.nameHi ?? null,
          unitId: input.unitId,
        },
      });
      return created.id;
    });
    return await answer(id);
  } catch (error) {
    if (isUniqueError(error)) throw await uniqueProblem(input.code);
    throw error;
  }
}

// A database rule caught a duplicate that the check missed: say which one it was.
async function uniqueProblem(code: string) {
  const byCode = await prisma.commodity.findUnique({ where: { code }, select: { id: true } });
  return byCode ? taken('This code', 'code', 'CODE_TAKEN') : NAME_TAKEN('commodity');
}

// Only name, nameHi, unitId and isActive can change. The `code` never changes.
export async function updateCommodity(id: string, input: UpdateCommodityBody) {
  try {
    await prisma.$transaction(async (tx) => {
      await repository.lock(tx, 'commodities');
      const current = await tx.commodity.findUnique({ where: { id } });
      if (!current) throw new NotFoundError('Commodity not found');

      if (input.name !== undefined && input.name !== current.name) {
        if (await repository.commodityFieldExists(tx, 'name', input.name, id)) {
          throw NAME_TAKEN('commodity');
        }
      }
      // Keeping the same unit is always fine, even if it was switched off since.
      if (input.unitId !== undefined && input.unitId !== current.unitId) {
        // Once a commodity has ANY listing (any status), its unit is fixed: 500 old listings in
        // litres must not turn into kilograms. The row lock waits for a listing that is being
        // saved right now, so the count below cannot miss it.
        await repository.lockCommodityRow(tx, id);
        if ((await tx.listing.count({ where: { commodityId: id } })) > 0) {
          throw new ConflictError('This commodity has listings, so its unit cannot be changed', [
            { field: 'unitId', code: 'COMMODITY_HAS_LISTINGS' },
          ]);
        }
        await assertUnitIsUsable(tx, input.unitId);
      }

      await tx.commodity.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.nameHi !== undefined ? { nameHi: input.nameHi } : {}),
          ...(input.unitId !== undefined ? { unitId: input.unitId } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
    });
    return await answer(id);
  } catch (error) {
    if (isUniqueError(error)) throw NAME_TAKEN('commodity');
    throw error;
  }
}
