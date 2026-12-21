import { api } from './client';

export interface User {
  id: string;
  name: string;
  phone: string;
  systemRole: 'USER' | 'ADMIN';
}

export interface AuthResult {
  user: User;
  accessToken: string;
}

export interface RegisterInput {
  name: string;
  phone: string;
  password: string;
}

export interface LoginInput {
  phone: string;
  password: string;
}

export function register(input: RegisterInput, signal?: AbortSignal) {
  return api.post<AuthResult>('/auth/register', input, signal);
}

export function login(input: LoginInput, signal?: AbortSignal) {
  return api.post<AuthResult>('/auth/login', input, signal);
}

export async function getMe(signal?: AbortSignal) {
  const data = await api.get<{ user: User }>('/auth/me', signal);
  return data.user;
}
