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
  // null when the person did not say how much.
  quantity: number | null;
  message: string | null;
  response: string | null;
  respondedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  snapshot: {
    // `code` (MILK...) is for the icon; null for an enquiry sent before it was saved.
    commodity: { id: string; code: string | null; name: string; nameHi: string | null };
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
  input: {
    sourceType: EnquirySourceType;
    sourceId: string;
    // Optional: the person may just ask, or offer without an amount.
    quantity?: number;
    message?: string;
  },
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

// One row of what needs me (for the Home page). No phone and no message text.
export interface AttentionItem {
  id: string;
  // NEEDS_REPLY: sent to my business and still Pending. HAS_REPLY: a reply to my enquiry that I
  // have not opened yet.
  reason: 'NEEDS_REPLY' | 'HAS_REPLY';
  // SUPPLY: about a supply listing (the buyer asked). REQUIREMENT: about a buyer requirement (the
  // seller offers). The sentence on Home needs it: "wants" or "can supply".
  sourceType: EnquirySourceType;
  // When it happened: sent (NEEDS_REPLY) or answered (HAS_REPLY).
  at: string;
  // null when the person did not say how much.
  quantity: number | null;
  commodity: { name: string; nameHi: string | null };
  unit: { name: string; nameHi: string | null; symbol: string };
  otherName: string;
}

export interface Attention {
  total: number;
  needsReply: number;
  newReplies: number;
  items: AttentionItem[];
}

export async function getEnquiryAttention(signal?: AbortSignal) {
  return api.get<Attention>('/enquiries/attention', signal);
}
