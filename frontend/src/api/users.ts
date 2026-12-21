import { api, request, type PageMeta } from './client';
import type { User } from './auth';

// What the server sends for "my profile": the user fields and the join date.
export interface Profile extends User {
  createdAt: string;
}

export async function getProfile(signal?: AbortSignal) {
  const data = await api.get<{ user: Profile }>('/users/me', signal);
  return data.user;
}

// Only the name can be changed here.
export async function updateProfile(input: { name: string }, signal?: AbortSignal) {
  const data = await api.put<{ user: Profile }>('/users/me', input, signal);
  return data.user;
}

// One user in the admin list.
export interface AdminUser {
  id: string;
  name: string;
  phone: string;
  systemRole: 'USER' | 'ADMIN';
  isActive: boolean;
  createdAt: string;
}

export interface UsersPage {
  users: AdminUser[];
  meta: PageMeta;
}

// Admin only. `search` finds users whose name contains the text.
export async function getUsers(
  { page, pageSize, search }: { page: number; pageSize: number; search: string },
  signal?: AbortSignal,
): Promise<UsersPage> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (search) query.set('search', search);
  const { data, meta } = await request<AdminUser[]>(`/users?${query.toString()}`, { signal });
  return { users: data, meta: meta ?? { page, pageSize, total: data.length } };
}
