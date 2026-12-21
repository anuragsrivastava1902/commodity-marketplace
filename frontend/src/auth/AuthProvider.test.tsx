import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { api, ApiError } from '../api/client';
import { errorResponse, mockFetch, okResponse } from '../test/helpers';
import { useAuth } from './AuthContext';
import { AuthProvider } from './AuthProvider';
import { getToken, saveToken } from './tokenStorage';

const USER = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };
const RESULT = { user: USER, accessToken: 'new-token' };

// A tiny screen that shows the auth state and has a button for each action.
function Probe() {
  const auth = useAuth();
  const location = useLocation();
  const [problem, setProblem] = useState('');
  return (
    <div>
      <p data-testid="status">{auth.status}</p>
      <p data-testid="user">{auth.user?.name ?? 'nobody'}</p>
      <p data-testid="path">{location.pathname}</p>
      <p data-testid="problem">{problem}</p>
      <button
        onClick={() =>
          auth
            .login({ phone: '9876543210', password: 'milk1234' })
            .catch((e: unknown) => setProblem(e instanceof ApiError ? e.code : 'other'))
        }
      >
        login
      </button>
      <button
        onClick={() =>
          auth.register({ name: 'Ramesh Kumar', phone: '9876543210', password: 'milk1234' })
        }
      >
        register
      </button>
      <button onClick={auth.logout}>logout</button>
      <button onClick={auth.retry}>retry</button>
      <button onClick={() => api.get('/anything').catch(() => undefined)}>call</button>
    </div>
  );
}

function renderProbe(path = '/somewhere') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </MemoryRouter>,
  );
}

const status = () => screen.getByTestId('status').textContent;

describe('AuthProvider on start', () => {
  it('is logged out, and calls nothing, when there is no saved token', () => {
    const fake = mockFetch();
    renderProbe();

    expect(status()).toBe('loggedOut');
    expect(fake).not.toHaveBeenCalled();
  });

  it('checks a saved token with /auth/me and logs the person in', async () => {
    saveToken('saved-token');
    const fake = mockFetch(okResponse({ user: USER }));
    renderProbe();

    expect(status()).toBe('loading');
    await waitFor(() => expect(status()).toBe('loggedIn'));
    expect(screen.getByTestId('user')).toHaveTextContent('Ramesh Kumar');
    expect(fake.mock.calls[0][0]).toBe('http://localhost:4000/api/v1/auth/me');
    expect(fake.mock.calls[0][1].headers.Authorization).toBe('Bearer saved-token');
  });

  it('clears a saved token that the server refuses (401) and logs out', async () => {
    saveToken('old-token');
    mockFetch(errorResponse(401, 'UNAUTHORIZED'));
    renderProbe();

    await waitFor(() => expect(status()).toBe('loggedOut'));
    expect(getToken()).toBeNull();
  });

  it('KEEPS the token when there is no connection, and can try again', async () => {
    saveToken('saved-token');
    mockFetch(new TypeError('Failed to fetch'), okResponse({ user: USER }));
    renderProbe();

    await waitFor(() => expect(status()).toBe('error'));
    expect(getToken()).toBe('saved-token');

    await userEvent.click(screen.getByRole('button', { name: 'retry' }));

    await waitFor(() => expect(status()).toBe('loggedIn'));
    expect(getToken()).toBe('saved-token');
  });

  it('keeps the token when the server has a problem (500)', async () => {
    saveToken('saved-token');
    mockFetch(errorResponse(500, 'INTERNAL_ERROR'));
    renderProbe();

    await waitFor(() => expect(status()).toBe('error'));
    expect(getToken()).toBe('saved-token');
  });
});

describe('AuthProvider actions', () => {
  it('login saves the token, sends it on the next calls and sets the user', async () => {
    const fake = mockFetch(okResponse(RESULT), okResponse({}));
    renderProbe();

    await userEvent.click(screen.getByRole('button', { name: 'login' }));

    await waitFor(() => expect(status()).toBe('loggedIn'));
    expect(screen.getByTestId('user')).toHaveTextContent('Ramesh Kumar');
    expect(getToken()).toBe('new-token');
    expect(fake.mock.calls[0][0]).toBe('http://localhost:4000/api/v1/auth/login');

    await userEvent.click(screen.getByRole('button', { name: 'call' }));
    await waitFor(() => expect(fake).toHaveBeenCalledTimes(2));
    expect(fake.mock.calls[1][1].headers.Authorization).toBe('Bearer new-token');
  });

  it('register saves the token and logs the person in', async () => {
    const fake = mockFetch(okResponse(RESULT));
    renderProbe();

    await userEvent.click(screen.getByRole('button', { name: 'register' }));

    await waitFor(() => expect(status()).toBe('loggedIn'));
    expect(getToken()).toBe('new-token');
    expect(fake.mock.calls[0][0]).toBe('http://localhost:4000/api/v1/auth/register');
  });

  it('a wrong password does not log anyone out and does not save a token', async () => {
    mockFetch(errorResponse(401, 'UNAUTHORIZED'));
    renderProbe();

    await userEvent.click(screen.getByRole('button', { name: 'login' }));

    await waitFor(() => expect(screen.getByTestId('problem')).toHaveTextContent('UNAUTHORIZED'));
    expect(getToken()).toBeNull();
    expect(status()).toBe('loggedOut');
  });

  it('logout clears the token, stops sending it and goes to the home page', async () => {
    const fake = mockFetch(okResponse(RESULT), okResponse({}));
    renderProbe('/account');
    await userEvent.click(screen.getByRole('button', { name: 'login' }));
    await waitFor(() => expect(status()).toBe('loggedIn'));

    await userEvent.click(screen.getByRole('button', { name: 'logout' }));

    expect(status()).toBe('loggedOut');
    expect(screen.getByTestId('user')).toHaveTextContent('nobody');
    expect(getToken()).toBeNull();
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/$/);

    await userEvent.click(screen.getByRole('button', { name: 'call' }));
    await waitFor(() => expect(fake).toHaveBeenCalledTimes(2));
    expect(fake.mock.calls[1][1].headers.Authorization).toBeUndefined();
  });

  it('logs out when ANY call gets a 401 while logged in', async () => {
    mockFetch(okResponse(RESULT), errorResponse(401, 'UNAUTHORIZED'));
    renderProbe();
    await userEvent.click(screen.getByRole('button', { name: 'login' }));
    await waitFor(() => expect(status()).toBe('loggedIn'));

    await userEvent.click(screen.getByRole('button', { name: 'call' }));

    await waitFor(() => expect(status()).toBe('loggedOut'));
    expect(getToken()).toBeNull();
  });
});

describe('useAuth', () => {
  it('tells the developer when AuthProvider is missing', () => {
    function Bad() {
      useAuth();
      return null;
    }
    const spy = console.error;
    console.error = () => undefined;
    try {
      expect(() => render(<Bad />)).toThrow('useAuth must be used inside AuthProvider');
    } finally {
      console.error = spy;
    }
  });
});
