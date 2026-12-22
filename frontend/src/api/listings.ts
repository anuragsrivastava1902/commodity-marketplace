import { api, request, type PageMeta } from './client';
import type { BusinessType } from './organisations';
import type { LocationType } from './locations';

export const LISTING_STATUSES = [
  'DRAFT',
  'ACTIVE',
  'PARTIALLY_FULFILLED',
  'SOLD',
  'EXPIRED',
  'CANCELLED',
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

interface PlaceItem {
  id: string;
  name: string;
  nameHi: string | null;
  type: LocationType;
}

export interface ListingValue {
  key: string;
  name: string;
  nameHi: string | null;
  type: 'NUMBER' | 'CHOICE';
  unitLabel: string | null;
  value: number | string;
  // The label of the chosen option (empty when the option was removed later).
  label: string | null;
  labelHi: string | null;
}

// One listing, as the server sends it. The unit is always the unit of the commodity.
export interface Listing {
  id: string;
  status: ListingStatus;
  commodity: { id: string; code: string; name: string; nameHi: string | null };
  unit: { name: string; nameHi: string | null; symbol: string };
  quantityTotal: number;
  quantityAvailable: number;
  pricePerUnit: number;
  location: PlaceItem & { path: PlaceItem[] };
  description: string | null;
  attributes: ListingValue[];
  // The business that sells. `phone` is null for a visitor: only a logged-in person gets it.
  seller: {
    // The id of the business (it opens the seller page). Never the id of a person.
    id: string;
    name: string;
    businessType: BusinessType;
    phone: string | null;
    location: PlaceItem & { path: PlaceItem[] };
  };
  // True when the listing belongs to the business of the person who asks.
  isMine: boolean;
  publishedAt: string | null;
  // When a closed listing (Sold, Expired, Cancelled) was closed. null for an open one.
  closedAt: string | null;
  // The last day the listing is open (YYYY-MM-DD, India time). null = until cancelled.
  availableUntil: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ListingEvent {
  id: string;
  fromStatus: ListingStatus | null;
  toStatus: ListingStatus;
  // null = the system (the expiry job).
  changedBy: { id: string; name: string } | null;
  createdAt: string;
}

export interface ValueInput {
  key: string;
  // A number for a NUMBER attribute, the option value for a CHOICE attribute.
  value: number | string;
}

export interface NewBusinessInput {
  name: string;
  businessType: BusinessType;
  phone: string;
}

export interface CreateListingInput {
  commodityId: string;
  quantity: number;
  pricePerUnit: number;
  locationId?: string;
  description?: string;
  availableUntil?: string;
  attributes: ValueInput[];
  // Only for a person who has no business yet: it is created together with the listing.
  business?: NewBusinessInput;
}

// Send only what changed. `description: null` removes the note.
export interface UpdateListingInput {
  quantity?: number;
  pricePerUnit?: number;
  locationId?: string;
  description?: string | null;
  // `null` removes the date.
  availableUntil?: string | null;
  attributes?: ValueInput[];
}

export async function createListing(input: CreateListingInput, signal?: AbortSignal) {
  return (await api.post<{ listing: Listing }>('/listings', input, signal)).listing;
}

export async function updateListing(id: string, input: UpdateListingInput, signal?: AbortSignal) {
  return (await api.put<{ listing: Listing }>(`/listings/${encodeURIComponent(id)}`, input, signal))
    .listing;
}

export async function publishListing(id: string, signal?: AbortSignal) {
  return (
    await api.post<{ listing: Listing }>(`/listings/${encodeURIComponent(id)}/publish`, {}, signal)
  ).listing;
}

export async function cancelListing(id: string, signal?: AbortSignal) {
  return (
    await api.post<{ listing: Listing }>(`/listings/${encodeURIComponent(id)}/cancel`, {}, signal)
  ).listing;
}

// Expired -> Active with a new date (YYYY-MM-DD).
export async function renewListing(id: string, availableUntil: string, signal?: AbortSignal) {
  return (
    await api.post<{ listing: Listing }>(
      `/listings/${encodeURIComponent(id)}/renew`,
      { availableUntil },
      signal,
    )
  ).listing;
}

export async function getListing(id: string, signal?: AbortSignal) {
  return (await api.get<{ listing: Listing }>(`/listings/${encodeURIComponent(id)}`, signal))
    .listing;
}

export async function getListingHistory(id: string, signal?: AbortSignal) {
  return (
    await api.get<{ events: ListingEvent[] }>(`/listings/${encodeURIComponent(id)}/history`, signal)
  ).events;
}

export interface ListingsPage {
  listings: Listing[];
  meta: PageMeta;
}

export async function getMyListings(
  {
    page,
    pageSize,
    status,
    group,
  }: {
    page: number;
    pageSize: number;
    status: ListingStatus[];
    // open = Draft, Active, Partly sold. closed = Sold, Expired, Cancelled. Not with `status`.
    group?: 'open' | 'closed';
  },
  signal?: AbortSignal,
): Promise<ListingsPage> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (status.length > 0) query.set('status', status.join(','));
  else if (group) query.set('group', group);
  const { data, meta } = await request<Listing[]>(`/listings/mine?${query.toString()}`, { signal });
  return { listings: data, meta: meta ?? { page, pageSize, total: data.length } };
}

// How many listings my business has in each status (for the chips in My listings).
export async function getMyListingCounts(
  signal?: AbortSignal,
): Promise<Record<ListingStatus, number>> {
  const { data } = await request<{ counts: Record<ListingStatus, number> }>(
    '/listings/mine/counts',
    { signal },
  );
  return data.counts;
}

// The public marketplace: open listings of everybody, newest published first. No login needed.
export async function getMarketplace(
  {
    page,
    pageSize,
    commodityId,
    locationId,
    sellerId,
    minPrice,
    maxPrice,
  }: {
    page: number;
    pageSize: number;
    commodityId?: string;
    locationId?: string;
    // Only the listings of one business (the seller page).
    sellerId?: string;
    // Price of ONE unit, as the person typed it ("40", "52.5"). Both ends are included.
    minPrice?: string;
    maxPrice?: string;
  },
  signal?: AbortSignal,
): Promise<ListingsPage> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (commodityId) query.set('commodityId', commodityId);
  if (locationId) query.set('locationId', locationId);
  if (sellerId) query.set('sellerId', sellerId);
  if (minPrice) query.set('minPrice', minPrice);
  if (maxPrice) query.set('maxPrice', maxPrice);
  const { data, meta } = await request<Listing[]>(`/listings?${query.toString()}`, { signal });
  return { listings: data, meta: meta ?? { page, pageSize, total: data.length } };
}
