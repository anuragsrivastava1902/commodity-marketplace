import { api } from './client';

export type AttributeType = 'NUMBER' | 'CHOICE';

export interface Unit {
  id: string;
  name: string;
  nameHi: string | null;
  symbol: string;
  isActive: boolean;
}

export interface AttributeOption {
  value: string;
  label: string;
  labelHi?: string;
}

// One quality detail of a commodity (Fat %, Grade...).
export interface Attribute {
  id: string;
  key: string;
  name: string;
  nameHi: string | null;
  type: AttributeType;
  unitLabel: string | null;
  isRequired: boolean;
  min: number | null;
  max: number | null;
  options: AttributeOption[] | null;
  sortOrder: number;
  isActive: boolean;
}

export interface Commodity {
  id: string;
  code: string;
  name: string;
  nameHi: string | null;
  isActive: boolean;
  unit: Unit;
  attributes: Attribute[];
}

// `includeInactive` works for admins only (the server ignores it for other people).
const query = (includeInactive: boolean) => (includeInactive ? '?includeInactive=true' : '');

export function getUnits(includeInactive = false, signal?: AbortSignal) {
  return api.get<Unit[]>(`/units${query(includeInactive)}`, signal);
}

export function getCommodities(includeInactive = false, signal?: AbortSignal) {
  return api.get<Commodity[]>(`/commodities${query(includeInactive)}`, signal);
}

// ---- Admin only. Send only what changed. `nameHi: null` removes the Hindi name. ----

export interface UnitInput {
  name: string;
  nameHi: string | null;
  symbol: string;
}

export async function createUnit(input: UnitInput, signal?: AbortSignal) {
  return (await api.post<{ unit: Unit }>('/units', input, signal)).unit;
}

export async function updateUnit(
  id: string,
  input: Partial<UnitInput> & { isActive?: boolean },
  signal?: AbortSignal,
) {
  return (await api.put<{ unit: Unit }>(`/units/${encodeURIComponent(id)}`, input, signal)).unit;
}

export interface CommodityInput {
  code: string;
  name: string;
  nameHi: string | null;
  unitId: string;
}

export async function createCommodity(input: CommodityInput, signal?: AbortSignal) {
  return (await api.post<{ commodity: Commodity }>('/commodities', input, signal)).commodity;
}

// The code is never sent: it cannot be changed.
export async function updateCommodity(
  id: string,
  input: Partial<Omit<CommodityInput, 'code'>> & { isActive?: boolean },
  signal?: AbortSignal,
) {
  return (
    await api.put<{ commodity: Commodity }>(`/commodities/${encodeURIComponent(id)}`, input, signal)
  ).commodity;
}

export interface AttributeInput {
  key: string;
  name: string;
  nameHi?: string | null;
  type: AttributeType;
  unitLabel?: string | null;
  isRequired?: boolean;
  min?: number | null;
  max?: number | null;
  options?: AttributeOption[];
  sortOrder?: number;
}

export async function createAttribute(
  commodityId: string,
  input: AttributeInput,
  signal?: AbortSignal,
) {
  return (
    await api.post<{ attribute: Attribute }>(
      `/commodities/${encodeURIComponent(commodityId)}/attributes`,
      input,
      signal,
    )
  ).attribute;
}

// The key and the type are never sent: they cannot be changed.
export async function updateAttribute(
  commodityId: string,
  attributeId: string,
  input: Partial<Omit<AttributeInput, 'key' | 'type'>> & { isActive?: boolean },
  signal?: AbortSignal,
) {
  return (
    await api.put<{ attribute: Attribute }>(
      `/commodities/${encodeURIComponent(commodityId)}/attributes/${encodeURIComponent(attributeId)}`,
      input,
      signal,
    )
  ).attribute;
}
