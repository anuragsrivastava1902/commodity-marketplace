import type { Location } from '../../generated/prisma/client';

// The ONLY way to turn a database place into something we send out. It lists the fields one by
// one, so a new column (for example `code`) can never leak by mistake.
export function toLocation(
  place: Pick<Location, 'id' | 'name' | 'nameHi' | 'type' | 'parentId' | 'isActive'>,
) {
  return {
    id: place.id,
    name: place.name,
    nameHi: place.nameHi,
    type: place.type,
    parentId: place.parentId,
    isActive: place.isActive,
  };
}

// One step of the path from the state down to a place.
export function toPathItem(place: Pick<Location, 'id' | 'name' | 'nameHi' | 'type'>) {
  return { id: place.id, name: place.name, nameHi: place.nameHi, type: place.type };
}
