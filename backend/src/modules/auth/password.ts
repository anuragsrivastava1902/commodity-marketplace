import bcrypt from 'bcrypt';
import { env } from '../../config/env';

export const PASSWORD_MIN_LENGTH = 8;
// bcrypt only reads the first 72 bytes, so we do not accept more.
export const PASSWORD_MAX_BYTES = 72;

export type PasswordProblem = 'TOO_SHORT' | 'TOO_LONG' | 'NO_LETTER' | 'NO_NUMBER';

// Returns the list of problems. An empty list means the password is strong enough.
export function validatePasswordStrength(password: string): PasswordProblem[] {
  const problems: PasswordProblem[] = [];
  if (password.length < PASSWORD_MIN_LENGTH) problems.push('TOO_SHORT');
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) problems.push('TOO_LONG');
  if (!/\p{L}/u.test(password)) problems.push('NO_LETTER');
  if (!/\d/.test(password)) problems.push('NO_NUMBER');
  return problems;
}

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, env.BCRYPT_ROUNDS);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
