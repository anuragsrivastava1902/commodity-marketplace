// The ONLY file that reads or writes the login token in the browser.
// If the browser blocks storage (for example private mode), nothing crashes.
// The person just has to log in again each time.
const KEY = 'accessToken';

export function getToken(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function saveToken(token: string) {
  try {
    localStorage.setItem(KEY, token);
  } catch {
    // Storage is blocked or full. The login still works until the page is closed.
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
