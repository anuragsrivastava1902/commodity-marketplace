import { api } from './client';

export type LocationType = 'STATE' | 'DISTRICT' | 'BLOCK' | 'VILLAGE';

// From the top to the bottom. A "village" is a gram panchayat.
export const LOCATION_LEVELS: readonly LocationType[] = ['STATE', 'DISTRICT', 'BLOCK', 'VILLAGE'];

export interface Location {
  id: string;
  name: string;
  nameHi: string | null;
  type: LocationType;
  parentId: string | null;
  isActive: boolean;
}

// One step of the path from the state down to a place.
export interface LocationPathItem {
  id: string;
  name: string;
  nameHi: string | null;
  type: LocationType;
}

export interface LocationPath {
  location: Location;
  path: LocationPathItem[];
}

// The states (parentId null), or the children of a place. `includeInactive` works for admins only.
export function getChildren(
  parentId: string | null,
  { includeInactive = false }: { includeInactive?: boolean } = {},
  signal?: AbortSignal,
) {
  const query = new URLSearchParams();
  if (parentId) query.set('parentId', parentId);
  if (includeInactive) query.set('includeInactive', 'true');
  const text = query.toString();
  return api.get<Location[]>(`/locations${text ? `?${text}` : ''}`, signal);
}

// One place and its path from the state down.
export function getLocation(id: string, signal?: AbortSignal) {
  return api.get<LocationPath>(`/locations/${encodeURIComponent(id)}`, signal);
}
