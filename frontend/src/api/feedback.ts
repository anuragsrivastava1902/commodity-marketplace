import { api, request, type PageMeta } from './client';

export type FeedbackCategory = 'PROBLEM' | 'IDEA' | 'OTHER';
export type FeedbackStatus = 'NEW' | 'SEEN' | 'DONE';

// Any logged-in person. `page` is the path of the page they were on (optional).
export async function sendFeedback(
  input: { category: FeedbackCategory; message: string; page?: string },
  signal?: AbortSignal,
) {
  return api.post<{ id: string }>('/feedback', input, signal);
}

// One feedback in the admin list.
export interface AdminFeedback {
  id: string;
  category: FeedbackCategory;
  message: string;
  page: string | null;
  userAgent: string | null;
  status: FeedbackStatus;
  createdAt: string;
  user: { id: string; name: string; phone: string };
}

export interface FeedbackPage {
  feedback: AdminFeedback[];
  meta: PageMeta;
}

// Admin only. `status` empty means all.
export async function getFeedback(
  { page, pageSize, status }: { page: number; pageSize: number; status: FeedbackStatus | '' },
  signal?: AbortSignal,
): Promise<FeedbackPage> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (status) query.set('status', status);
  const { data, meta } = await request<AdminFeedback[]>(`/feedback?${query.toString()}`, {
    signal,
  });
  return { feedback: data, meta: meta ?? { page, pageSize, total: data.length } };
}

export async function setFeedbackStatus(id: string, status: FeedbackStatus, signal?: AbortSignal) {
  const { data } = await request<{ feedback: AdminFeedback }>(`/feedback/${id}/status`, {
    method: 'PATCH',
    body: { status },
    signal,
  });
  return data.feedback;
}
