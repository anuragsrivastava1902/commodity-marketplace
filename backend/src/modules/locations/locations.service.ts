import { NotFoundError } from '../../utils/errors';
import { toLocation, toPathItem } from './locations.mapper';
import * as repository from './locations.repository';

export { getDescendantIds } from './locations.repository';

// `wantsInactive` is only honoured for an admin. For everybody else it is ignored, so a normal
// user never sees a place that is switched off.
export async function listChildren(options: {
  parentId?: string;
  wantsInactive: boolean;
  isAdmin: boolean;
}) {
  const { parentId, wantsInactive, isAdmin } = options;

  // A wrong id is an error (404), not an empty list, so it is not hidden.
  if (parentId && !(await repository.findLocationById(parentId))) {
    throw new NotFoundError('Place not found');
  }

  const places = await repository.findChildren(parentId ?? null, wantsInactive && isAdmin);

  // The database order is by name; here the letter case is ignored (so "bari" sits next to "Bari").
  return places
    .map(toLocation)
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id),
    );
}

// A place that is switched off can still be read by its id (old data must still show its name).
export async function getLocation(id: string) {
  const place = await repository.findLocationById(id);
  if (!place) throw new NotFoundError('Place not found');

  const path = await repository.findPath(id);
  return { location: toLocation(place), path: path.map(toPathItem) };
}
