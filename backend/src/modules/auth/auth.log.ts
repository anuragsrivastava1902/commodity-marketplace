import { logger } from '../../config/logger';
import { maskPhone } from './phone';

interface Log {
  warn: (object: Record<string, unknown>, message: string) => void;
}

// Writes a failed login to the log. The phone is hidden except the last 4 digits.
// The password is never given to this function, so it can never be logged.
export function logFailedLogin(phone: string, reason: string, log: Log = logger) {
  log.warn({ phone: maskPhone(phone), reason }, 'Login failed');
}
