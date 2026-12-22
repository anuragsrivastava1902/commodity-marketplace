import { api, request, type PageMeta } from './client';
import type { Listing } from './listings';
import type { BusinessType } from './organisations';

export const REQUIREMENT_STATUSES = ['ACTIVE', 'PAUSED', 'CLOSED', 'EXPIRED'] as const;
export type RequirementStatus = (typeof REQUIREMENT_STATUSES)[number];

export const FREQUENCIES = ['ONE_TIME', 'DAILY', 'WEEKLY', 'MONTHLY'] as const;
export type Frequency = (typeof FREQUENCIES)[number];

type Place = Listing['location'];

// One quality need of a buyer: a lowest and/or highest number, or the accepted options.
export interface QualityNeed {
  key: string;
  name: string;
  nameHi: string | null;
  type: 'NUMBER' | 'CHOICE';
  unitLabel: string | null;
  min: number | null;
  max: number | null;
  // For a CHOICE: the accepted options. Empty for a NUMBER.
  accepted: { value: string; label: string | null; labelHi: string | null }[];
}

// A buyer requirement as the server sends it. It is NOT an order: it reserves no stock.
export interface Requirement {
  id: string;
  status: RequirementStatus;
  commodity: { id: string; code: string; name: string; nameHi: string | null };
  unit: { name: string; nameHi: string | null; symbol: string };
  quantity: number;
  frequency: Frequency;
  expectedPricePerUnit: number | null;
  description: string | null;
  location: Place;
  qualityRequirements: QualityNeed[];
  // The last day it is open (YYYY-MM-DD, India time).
  validUntil: string;
  postedAt: string;
  isMine: boolean;
  // The business that wants to buy. `phone` is null for a visitor.
  buyer: {
    id: string;
    name: string;
    businessType: BusinessType;
    phone: string | null;
    location: Place;
  };
}

export interface RequirementEvent {
  id: string;
  fromStatus: RequirementStatus | null;
  toStatus: RequirementStatus;
  // null = the system (the expiry job).
  changedBy: { id: string; name: string } | null;
  createdAt: string;
}

export interface QualityInput {
  key: string;
  min?: number;
  max?: number;
  accepted?: string[];
}

export interface RequirementInput {
  quantity: number;
  frequency: Frequency;
  // `null` removes the price (only when changing).
  expectedPricePerUnit?: number | null;
  description?: string | null;
  locationId: string;
  validUntil: string;
  qualityRequirements: QualityInput[];
}

export interface CreateRequirementInput extends Omit<RequirementInput, 'description'> {
  commodityId: string;
  description?: string;
  // Only for a person with no business: created together with the requirement.
  business?: { name: string; businessType: BusinessType; phone: string; locationId: string };
}

export interface RequirementsPage {
  requirements: Requirement[];
  meta: PageMeta;
}

const url = (id: string) => `/requirements/${encodeURIComponent(id)}`;

export async function createRequirement(input: CreateRequirementInput, signal?: AbortSignal) {
  return (await api.post<{ requirement: Requirement }>('/requirements', input, signal)).requirement;
}

export async function updateRequirement(
  id: string,
  input: Partial<RequirementInput>,
  signal?: AbortSignal,
) {
  return (await api.put<{ requirement: Requirement }>(url(id), input, signal)).requirement;
}

const action = async (id: string, name: string, body: object, signal?: AbortSignal) =>
  (await api.post<{ requirement: Requirement }>(`${url(id)}/${name}`, body, signal)).requirement;

export const pauseRequirement = (id: string, signal?: AbortSignal) =>
  action(id, 'pause', {}, signal);
export const resumeRequirement = (id: string, signal?: AbortSignal) =>
  action(id, 'resume', {}, signal);
export const closeRequirement = (id: string, signal?: AbortSignal) =>
  action(id, 'close', {}, signal);
export const renewRequirement = (id: string, validUntil: string, signal?: AbortSignal) =>
  action(id, 'renew', { validUntil }, signal);

export async function getRequirement(id: string, signal?: AbortSignal) {
  return (await api.get<{ requirement: Requirement }>(url(id), signal)).requirement;
}

export async function getRequirementHistory(id: string, signal?: AbortSignal) {
  return (await api.get<{ events: RequirementEvent[] }>(`${url(id)}/history`, signal)).events;
}

export async function getMyRequirements(
  { page, pageSize, group }: { page: number; pageSize: number; group: 'open' | 'closed' },
  signal?: AbortSignal,
): Promise<RequirementsPage> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize), group });
  const { data, meta } = await request<Requirement[]>(`/requirements/mine?${query}`, { signal });
  return { requirements: data, meta: meta ?? { page, pageSize, total: data.length } };
}

// The public list: open requirements of everybody, newest first. No login needed.
export async function getRequirements(
  {
    page,
    pageSize,
    commodityId,
    locationId,
    frequency,
    minQuantity,
    buyerId,
  }: {
    page: number;
    pageSize: number;
    commodityId?: string;
    locationId?: string;
    frequency?: Frequency;
    // As typed ("100", "2.5"). Only requirements that ask for at least this much.
    minQuantity?: string;
    // Only the requirements of one business (the seller page).
    buyerId?: string;
  },
  signal?: AbortSignal,
): Promise<RequirementsPage> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (commodityId) query.set('commodityId', commodityId);
  if (locationId) query.set('locationId', locationId);
  if (frequency) query.set('frequency', frequency);
  if (minQuantity) query.set('minQuantity', minQuantity);
  if (buyerId) query.set('buyerId', buyerId);
  const { data, meta } = await request<Requirement[]>(`/requirements?${query}`, { signal });
  return { requirements: data, meta: meta ?? { page, pageSize, total: data.length } };
}
