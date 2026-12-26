import { api, request, type PageMeta } from './client';

export type EnquirySourceType = 'SUPPLY' | 'REQUIREMENT';
export type EnquiryStatus = 'PENDING' | 'RESPONDED' | 'CLOSED';
export type EnquiryBox = 'sent' | 'received';

// One side of an enquiry. `personName` is only on the sender.
export interface EnquiryParty {
  businessName: string | null;
  personName: string | null;
  phone: string;
}

// An enquiry as the server sends it. It is NOT an order and NOT an offer: no price, no reserved
// stock. `snapshot` is what it was about when it was sent and never changes.
export interface Enquiry {
  id: string;
  sourceType: EnquirySourceType;
  listingId: string | null;
  requirementId: string | null;
  status: EnquiryStatus;
  quantity: number;
  message: string | null;
  response: string | null;
  respondedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  snapshot: {
    commodity: { id: string; name: string; nameHi: string | null };
    unit: { name: string; nameHi: string | null; symbol: string };
    pricePerUnit: number | null;
    place: Array<{ name: string; nameHi: string | null; type: string }>;
  };
  sender: EnquiryParty;
  receiver: EnquiryParty;
  myRole: 'SENDER' | 'RECEIVER';
  // Is the listing or the requirement still open now? The history stays either way.
  sourceOpen: boolean;
}

export interface EnquiriesPage {
  enquiries: Enquiry[];
  meta: PageMeta;
}

export async function createEnquiry(
  input: { sourceType: EnquirySourceType; sourceId: string; quantity: number; message?: string },
  signal?: AbortSignal,
) {
  const data = await api.post<{ enquiry: Enquiry }>('/enquiries', input, signal);
  return data.enquiry;
}

export async function getEnquiries(
  {
    box,
    page,
    pageSize,
    status,
  }: { box: EnquiryBox; page: number; pageSize: number; status?: EnquiryStatus },
  signal?: AbortSignal,
): Promise<EnquiriesPage> {
  const query = new URLSearchParams({ box, page: String(page), pageSize: String(pageSize) });
  if (status) query.set('status', status);
  const { data, meta } = await request<Enquiry[]>(`/enquiries?${query.toString()}`, { signal });
  return { enquiries: data, meta: meta ?? { page, pageSize, total: data.length } };
}

export async function getEnquiry(id: string, signal?: AbortSignal) {
  const data = await api.get<{ enquiry: Enquiry }>(`/enquiries/${id}`, signal);
  return data.enquiry;
}

export async function respondToEnquiry(id: string, response: string, signal?: AbortSignal) {
  const data = await api.post<{ enquiry: Enquiry }>(
    `/enquiries/${id}/respond`,
    { response },
    signal,
  );
  return data.enquiry;
}

export async function closeEnquiry(id: string, signal?: AbortSignal) {
  const data = await api.post<{ enquiry: Enquiry }>(`/enquiries/${id}/close`, undefined, signal);
  return data.enquiry;
}

// How many enquiries wait for my reply (Pending, sent to my business).
export async function getEnquiryCounts(signal?: AbortSignal) {
  return api.get<{ pendingReceived: number }>('/enquiries/counts', signal);
}
