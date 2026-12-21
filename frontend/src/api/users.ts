import { api } from './client';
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
