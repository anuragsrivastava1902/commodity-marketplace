import { env } from '../config/env';

// How long we wait for the server before we give up.
const TIMEOUT_MS = 10_000;

// The free server sleeps after 15 minutes without a visitor and needs up to about a minute to wake.
// While it wakes, the answer is a connection failure or a 502, 503 or 504 from the host.
// A READ (GET) is safe to repeat, so we try again by ourselves for about two minutes at most.
// Only reads are repeated: a repeated POST could save the same thing twice.
const WAKING_STATUSES = new Set([502, 503, 504]);
const retryConfig = { attempts: 8, delayMs: 4000 };

// For tests: fewer tries and shorter waits. `attempts: 1` means "never try again".
export function setRetryConfig(config: { attempts: number; delayMs: number }) {
  retryConfig.attempts = config.attempts;
  retryConfig.delayMs = config.delayMs;
}

// How many requests are waiting for a sleeping server right now. The page shows a friendly
// "the server is waking up" note while it is more than zero (see components/layout/WakingNote).
let wakingCount = 0;
const wakingListeners = new Set<() => void>();

function changeWaking(by: number) {
  wakingCount += by;
  wakingListeners.forEach((listener) => listener());
}

export function subscribeWaking(listener: () => void) {
  wakingListeners.add(listener);
  return () => {
    wakingListeners.delete(listener);
  };
}

export function isWaking() {
  return wakingCount > 0;
}

// Waits, but stops at once when the caller cancels.
function pause(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal?.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done);
  });
}

// One call to the health address when the website opens. It wakes a sleeping server at once, while
// the person is still reading the first screen. It does not touch the database. Errors are ignored.
export function wakeServer() {
  fetch(`${env.apiUrl}/api/v1/health`, { method: 'GET' }).catch(() => {});
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
}

export interface ApiResult<T> {
  data: T;
  meta?: PageMeta;
}

// Every problem with an API call becomes an ApiError with a `code`.
// The code is used to show a message in the chosen language (see errors.* in the locale files).
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown[];

  constructor(status: number, code: string, message: string, details: unknown[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// The login token. It is kept in memory here. Saving it in the browser is done in
// src/auth/tokenStorage.ts, and the AuthProvider connects the two.
let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

// Called when the server says 401 while a person is logged in (the token ended or was refused).
// The AuthProvider sets this to log the person out. A wrong password at login is NOT such a
// case, because nobody is logged in then.
let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  // Use THIS token instead of the current login. Needed for one job that runs after the login was
  // cleared (removing this device when a person logs out). A 401 then does not log anybody out.
  token?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

// The ONLY function in the website that calls fetch.
export async function request<T>(
  path: string,
  { method = 'GET', body, signal, token }: RequestOptions = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const bearer = token ?? authToken;
  if (bearer) headers.Authorization = `Bearer ${bearer}`;

  const mayRepeat = method === 'GET';
  let response: Response;
  let counted = false;

  try {
    for (let attempt = 1; ; attempt++) {
      // Stop waiting after TIMEOUT_MS, or when the caller cancels.
      const timeout = AbortSignal.timeout(TIMEOUT_MS);
      const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
      const canTryAgain = mayRepeat && attempt < retryConfig.attempts && !signal?.aborted;

      try {
        response = await fetch(`${env.apiUrl}/api/v1${path}`, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: combined,
        });
      } catch {
        // No connection, server down, blocked by the browser, or too slow.
        if (!canTryAgain || signal?.aborted) {
          throw new ApiError(0, 'NETWORK_ERROR', 'Cannot connect to the service');
        }
        if (!counted) {
          counted = true;
          changeWaking(1);
        }
        await pause(retryConfig.delayMs, signal);
        if (signal?.aborted)
          throw new ApiError(0, 'NETWORK_ERROR', 'Cannot connect to the service');
        continue;
      }

      if (WAKING_STATUSES.has(response.status) && canTryAgain) {
        if (!counted) {
          counted = true;
          changeWaking(1);
        }
        await pause(retryConfig.delayMs, signal);
        if (signal?.aborted)
          throw new ApiError(0, 'NETWORK_ERROR', 'Cannot connect to the service');
        continue;
      }
      break;
    }
  } finally {
    if (counted) changeWaking(-1);
  }

  if (response.status === 401 && token === undefined && authToken) onUnauthorized?.();

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw new ApiError(
      response.status,
      'UNKNOWN_ERROR',
      'The answer was not in the expected format',
    );
  }

  if (isRecord(json) && json.success === true && 'data' in json) {
    return { data: json.data as T, meta: json.meta as PageMeta | undefined };
  }

  if (isRecord(json) && json.success === false && isRecord(json.error)) {
    const { code, message, details } = json.error;
    throw new ApiError(
      response.status,
      typeof code === 'string' ? code : 'UNKNOWN_ERROR',
      typeof message === 'string' ? message : 'Request failed',
      Array.isArray(details) ? details : [],
    );
  }

  throw new ApiError(response.status, 'UNKNOWN_ERROR', 'The answer was not in the expected format');
}

// Short helpers that return only the data.
export const api = {
  get: async <T>(path: string, signal?: AbortSignal) => (await request<T>(path, { signal })).data,
  post: async <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    (await request<T>(path, { method: 'POST', body, signal })).data,
  put: async <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    (await request<T>(path, { method: 'PUT', body, signal })).data,
  delete: async <T>(path: string, signal?: AbortSignal) =>
    (await request<T>(path, { method: 'DELETE', signal })).data,
};
