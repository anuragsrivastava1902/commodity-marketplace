import { api } from './client';
import type { LocationType } from './locations';

export const BUSINESS_TYPES = [
  'FARMER',
  'COLLECTION_CENTRE',
  'TRADER',
  'WHOLESALER',
  'DAIRY',
  'PROCESSING_COMPANY',
] as const;

export type BusinessType = (typeof BUSINESS_TYPES)[number];

export interface OrganisationPlaceItem {
  id: string;
  name: string;
  nameHi: string | null;
  type: LocationType;
}

// My business, as the server sends it.
export interface Organisation {
  id: string;
  name: string;
  businessType: BusinessType;
  phone: string;
  isActive: boolean;
  myRole: 'OWNER' | 'MEMBER';
  createdAt: string;
  location: OrganisationPlaceItem & { path: OrganisationPlaceItem[] };
}

// My business, or null when I have not set one up yet.
export async function getMyOrganisation(signal?: AbortSignal) {
  const data = await api.get<{ organisation: Organisation | null }>('/organisations/me', signal);
  return data.organisation;
}

export interface OrganisationInput {
  name: string;
  businessType: BusinessType;
  phone: string;
  locationId: string;
}

export async function createOrganisation(input: OrganisationInput, signal?: AbortSignal) {
  const data = await api.post<{ organisation: Organisation }>('/organisations', input, signal);
  return data.organisation;
}

// Owner only. Send only what changed.
export async function updateOrganisation(
  id: string,
  input: Partial<OrganisationInput> & { isActive?: boolean },
  signal?: AbortSignal,
) {
  const data = await api.put<{ organisation: Organisation }>(
    `/organisations/${encodeURIComponent(id)}`,
    input,
    signal,
  );
  return data.organisation;
}
