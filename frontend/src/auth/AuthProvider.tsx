import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import * as authApi from '../api/auth';
import { ApiError, setAuthToken, setUnauthorizedHandler } from '../api/client';
import { removeThisDevice } from '../push/browserPush';
import { AuthContext, type AuthContextValue, type AuthStatus } from './AuthContext';
import { clearToken, getToken, saveToken } from './tokenStorage';

interface State {
  status: AuthStatus;
  user: authApi.User | null;
  error: unknown;
  loggedOutByChoice: boolean;
}

const LOGGED_OUT: State = {
  status: 'loggedOut',
  user: null,
  error: null,
  loggedOutByChoice: false,
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  // With a saved token we first have to check it. Without one, nobody is logged in.
  const [state, setState] = useState<State>(() =>
    getToken()
      ? { status: 'loading', user: null, error: null, loggedOutByChoice: false }
      : LOGGED_OUT,
  );
  const [attempt, setAttempt] = useState(0);

  const forgetLogin = useCallback(() => {
    clearToken();
    setAuthToken(null);
    setState(LOGGED_OUT);
  }, []);

  // When the server refuses our token while someone is logged in, log them out.
  useEffect(() => {
    setUnauthorizedHandler(forgetLogin);
    return () => setUnauthorizedHandler(null);
  }, [forgetLogin]);

  // On start (and on retry): check the saved token.
  useEffect(() => {
    const token = getToken();
    if (!token) return;

    setAuthToken(token);
    const controller = new AbortController();

    authApi
      .getMe(controller.signal)
      .then((user) => {
        if (!controller.signal.aborted)
          setState({ status: 'loggedIn', user, error: null, loggedOutByChoice: false });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          // The token ended or was refused: log out.
          forgetLogin();
        } else {
          // No connection, or the server has a problem. Keep the token, so a retry can work.
          setState({ status: 'error', user: null, error, loggedOutByChoice: false });
        }
      });

    return () => controller.abort();
  }, [attempt, forgetLogin]);

  const startSession = useCallback((result: authApi.AuthResult) => {
    saveToken(result.accessToken);
    setAuthToken(result.accessToken);
    setState({
      status: 'loggedIn',
      user: result.user,
      error: null,
      loggedOutByChoice: false,
    });
  }, []);

  const login = useCallback(
    async (input: authApi.LoginInput) => startSession(await authApi.login(input)),
    [startSession],
  );

  const register = useCallback(
    async (input: authApi.RegisterInput) => startSession(await authApi.register(input)),
    [startSession],
  );

  const logout = useCallback(() => {
    // A shared phone must not keep this person's alerts: this device is removed (in the background,
    // with this person's own token, because the login is cleared right after).
    const token = getToken();
    if (token) void removeThisDevice(token);
    forgetLogin();
    // Remember that the person chose this, so a protected page sends them home (not to login).
    setState({ ...LOGGED_OUT, loggedOutByChoice: true });
    navigate('/');
  }, [forgetLogin, navigate]);

  const updateUser = useCallback((user: authApi.User) => {
    // Only when someone is logged in: a late answer must not log anybody in again.
    setState((current) => (current.status === 'loggedIn' ? { ...current, user } : current));
  }, []);

  const retry = useCallback(() => {
    setState({ status: 'loading', user: null, error: null, loggedOutByChoice: false });
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, login, register, logout, updateUser, retry }),
    [state, login, register, logout, updateUser, retry],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
