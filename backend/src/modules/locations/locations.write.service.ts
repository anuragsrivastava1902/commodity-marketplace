import { prisma } from '../../config/prisma';
import type { LocationType } from '../../generated/prisma/client';
import { ConflictError, NotFoundError, ValidationError } from '../../utils/errors';
import { toLocation } from './locations.mapper';
import * as repository from './locations.repository';
import type { CreateLocationBody, UpdateLocationBody } from './locations.schema';

// The levels are fixed. This is the type of the parent that each type needs (null = no parent).
const PARENT_TYPE: Record<LocationType, LocationType | null> = {
  STATE: null,
  DISTRICT: 'STATE',
  BLOCK: 'DISTRICT',
  VILLAGE: 'BLOCK',
};

const NAME_TAKEN = () =>
  new ConflictError('A place with this name already exists here', [
    { field: 'name', code: 'NAME_TAKEN' },
  ]);

function isUniqueError(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

function problem(field: string, code: string, message: string) {
  return new ValidationError(message, [{ field, code }]);
}

export async function createLocation(input: CreateLocationBody) {
  const parentId = input.parentId ?? null;
  const neededParent = PARENT_TYPE[input.type];

  // The shape of the request (no database needed yet).
  if (neededParent === null && parentId !== null) {
    throw problem('parentId', 'PARENT_NOT_ALLOWED', 'A state has no parent');
  }
  if (neededParent !== null && parentId === null) {
    throw problem('parentId', 'PARENT_REQUIRED', 'This kind of place needs a parent');
  }

  try {
    return await prisma.$transaction(async (tx) => {
      // One admin at a time per parent, so the name check below cannot be beaten by a second admin.
      await repository.lockSiblings(tx, parentId);

      if (parentId !== null) {
        const parent = await tx.location.findUnique({ where: { id: parentId } });
        if (!parent) throw new NotFoundError('The parent place was not found');
        if (parent.type !== neededParent) {
          throw problem('parentId', 'PARENT_WRONG_TYPE', 'The parent is the wrong kind of place');
        }
        if (!parent.isActive) {
          throw problem('parentId', 'PARENT_INACTIVE', 'The parent place is switched off');
        }
      }

      if (await repository.nameExistsUnderParent(tx, parentId, input.name)) throw NAME_TAKEN();

      const place = await tx.location.create({
        data: { name: input.name, nameHi: input.nameHi ?? null, type: input.type, parentId },
      });
      return { location: toLocation(place) };
    });
  } catch (error) {
    // A safety net: the database rule caught a duplicate that the check missed.
    if (isUniqueError(error)) throw NAME_TAKEN();
    throw error;
  }
}

// Only name, nameHi and isActive can change. The type and the parent never change here.
export async function updateLocation(id: string, input: UpdateLocationBody) {
  try {
    return await prisma.$transaction(async (tx) => {
      const current = await tx.location.findUnique({ where: { id } });
      if (!current) throw new NotFoundError('Place not found');

      await repository.lockSiblings(tx, current.parentId);

      if (input.name !== undefined && input.name !== current.name) {
        if (await repository.nameExistsUnderParent(tx, current.parentId, input.name, id)) {
          throw NAME_TAKEN();
        }
      }

      const place = await tx.location.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.nameHi !== undefined ? { nameHi: input.nameHi } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
      return { location: toLocation(place) };
    });
  } catch (error) {
    if (isUniqueError(error)) throw NAME_TAKEN();
    throw error;
  }
}
