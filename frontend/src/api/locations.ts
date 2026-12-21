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

// Admin only. `type` and `parentId` are set when a place is created and never change later.
export async function createLocation(
  input: { name: string; nameHi: string | null; type: LocationType; parentId: string | null },
  signal?: AbortSignal,
) {
  const data = await api.post<{ location: Location }>('/locations', input, signal);
  return data.location;
}

// Admin only. Send only what changed. `nameHi: null` removes the Hindi name.
export async function updateLocation(
  id: string,
  input: { name?: string; nameHi?: string | null; isActive?: boolean },
  signal?: AbortSignal,
) {
  const data = await api.put<{ location: Location }>(
    `/locations/${encodeURIComponent(id)}`,
    input,
    signal,
  );
  return data.location;
}
