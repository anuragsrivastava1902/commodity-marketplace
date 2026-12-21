import { createContext, useContext } from 'react';
import type { LoginInput, RegisterInput, User } from '../api/auth';

// loading   = we are checking a saved login
// loggedIn  = we know who the person is
// loggedOut = nobody is logged in
// error     = we have a saved login but could not check it (no connection). It is kept, and
//             the person can try again.
export type AuthStatus = 'loading' | 'loggedIn' | 'loggedOut' | 'error';

export interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  error: unknown;
  // true right after the person pressed Log out (not when the login ended by itself).
  loggedOutByChoice: boolean;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => void;
  // Replace the logged in user (for example after the name was changed), without a new login.
  updateUser: (user: User) => void;
  // Check the saved login again after status "error".
  retry: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
