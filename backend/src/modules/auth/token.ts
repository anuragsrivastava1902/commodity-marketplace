import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { UnauthorizedError } from '../../utils/errors';

// We always use this one algorithm, for signing and for checking.
// Checking with a fixed list stops tokens that say "alg: none" or use another algorithm.
const ALGORITHM = 'HS256';

// Our user ids are UUIDs. A token with anything else cannot be ours, and the database would
// fail on it (a 500 error), so we refuse it here.
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function signAccessToken(userId: string): string {
  return jwt.sign({}, env.JWT_SECRET, {
    algorithm: ALGORITHM,
    subject: userId,
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

// Returns the user id from a good token. Any problem gives the same safe 401.
export function verifyAccessToken(token: string): { userId: string } {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: [ALGORITHM] });
    if (
      typeof payload === 'string' ||
      typeof payload.sub !== 'string' ||
      !UUID_PATTERN.test(payload.sub)
    ) {
      throw new Error('No user id in token');
    }
    return { userId: payload.sub };
  } catch {
    throw new UnauthorizedError('Your login is not valid. Please log in again.');
  }
}
