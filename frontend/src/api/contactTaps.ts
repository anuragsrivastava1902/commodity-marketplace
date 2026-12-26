import { api, request, type PageMeta } from './client';

export type TapSource = 'LISTING' | 'REQUIREMENT' | 'SELLER';

export interface TapTarget {
  type: TapSource;
  id: string;
}

// Tells the server that a logged-in person tapped Call. It runs in the background: it never throws
// and nobody waits for it, so a failure can never stop the call from opening.
export function sendTap(target: TapTarget): void {
  api.post('/contact-taps', target).catch(() => {});
}

// The owner of a listing, a requirement or a business: how many times the phone was tapped.
export async function getTapCount(target: TapTarget, signal?: AbortSignal) {
  const query = new URLSearchParams({ type: target.type, id: target.id });
  const data = await api.get<{ count: number }>(`/contact-taps/count?${query.toString()}`, signal);
  return data.count;
}

// One tap in the admin list.
export interface AdminTap {
  id: string;
  type: TapSource;
  createdAt: string;
  user: { id: string; name: string; phone: string };
  sourceId: string;
  commodity: { name: string; nameHi: string | null } | null;
  business: { id: string; name: string };
}

export interface TapsPage {
  taps: AdminTap[];
  meta: PageMeta;
}

// Admin only. `type` empty means all.
export async function getTaps(
  { page, pageSize, type }: { page: number; pageSize: number; type: TapSource | '' },
  signal?: AbortSignal,
): Promise<TapsPage> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (type) query.set('type', type);
  const { data, meta } = await request<AdminTap[]>(`/contact-taps?${query.toString()}`, { signal });
  return { taps: data, meta: meta ?? { page, pageSize, total: data.length } };
}
