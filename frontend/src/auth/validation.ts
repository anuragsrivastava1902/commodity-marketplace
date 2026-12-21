// The same rules as the backend (see backend/src/modules/auth). They are checked here first so
// the person gets an answer at once. The backend checks again, because it never trusts the website.
// Each function returns a CODE (see auth.errors.* in the locale files) or null when the value is good.

export type FieldName = 'name' | 'phone' | 'password';

export function validateName(value: string): string | null {
  const name = value.trim();
  if (name === '') return 'REQUIRED';
  if (name.length < 2) return 'TOO_SHORT';
  if (name.length > 100) return 'TOO_LONG';
  return null;
}

export function validatePhone(value: string): string | null {
  if (value === '') return 'REQUIRED';
  if (!/^\d{10}$/.test(value)) return 'PHONE_MUST_BE_10_DIGITS';
  if (!/^[5-9]/.test(value)) return 'PHONE_MUST_START_5_TO_9';
  return null;
}

// New password (register): strength rules. Returns the first problem.
export function validateNewPassword(value: string): string | null {
  if (value === '') return 'REQUIRED';
  if (value.length < 8) return 'TOO_SHORT';
  if (new TextEncoder().encode(value).length > 72) return 'TOO_LONG';
  if (!/\p{L}/u.test(value)) return 'NO_LETTER';
  if (!/\d/.test(value)) return 'NO_NUMBER';
  return null;
}

// Existing password (login): only check that something was typed.
export function validateExistingPassword(value: string): string | null {
  return value === '' ? 'REQUIRED' : null;
}
