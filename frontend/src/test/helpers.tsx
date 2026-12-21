import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { AuthProvider } from '../auth/AuthProvider';
import { AppRoutes } from '../routes';

// Shows the whole website at the given address (no real browser needed).
// `path` can also be { pathname, state } to test a page that was reached from another page.
export function renderApp(path: string | { pathname: string; state?: unknown } = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
}

// An answer in our standard success shape.
export function okResponse(data: unknown, meta?: unknown) {
  return new Response(JSON.stringify({ success: true, data, ...(meta ? { meta } : {}) }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

// An answer in our standard error shape.
export function errorResponse(status: number, code: string, message = 'Something failed') {
  return new Response(JSON.stringify({ success: false, error: { code, message, details: [] } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// Replaces fetch with a fake for one test. Returns the fake so the test can look at the calls.
export function mockFetch(...answers: Array<Response | Error>) {
  const fake = vi.fn();
  for (const answer of answers) {
    if (answer instanceof Error) fake.mockRejectedValueOnce(answer);
    else fake.mockResolvedValueOnce(answer);
  }
  vi.stubGlobal('fetch', fake);
  return fake;
}

export const HEALTH_DATA = {
  status: 'ok',
  uptimeSeconds: 5,
  timestamp: '2026-12-20T10:00:00.000Z',
  environment: 'development',
};
