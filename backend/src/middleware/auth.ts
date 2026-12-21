import type { RequestHandler } from 'express';
import { logger } from '../config/logger';
import type { SystemRole } from '../generated/prisma/client';
import { getCurrentUser } from '../modules/auth/auth.service';
import { verifyAccessToken } from '../modules/auth/token';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';

// The person always gets the same safe message. The real reason goes only to the log.
const SAFE_MESSAGE = 'You must log in to do this';

function reject(reason: string): never {
  logger.debug({ reason }, 'Request refused: not logged in');
  throw new UnauthorizedError(SAFE_MESSAGE);
}

// Use on every route that needs a logged-in user. It puts the user on `req.user`.
// The user is read from the database on every request, so a user who was disabled or
// deleted after logging in is stopped at once.
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header) reject('NO_HEADER');

  const [scheme, token, ...rest] = header!.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token || rest.length > 0) reject('BAD_HEADER');

  let userId: string;
  try {
    userId = verifyAccessToken(token!).userId;
  } catch {
    return reject('BAD_OR_EXPIRED_TOKEN');
  }

  const user = await getCurrentUser(userId);
  if (!user) reject('USER_MISSING_OR_DISABLED');

  req.user = user!;
  next();
};

// Use AFTER requireAuth, for example: router.get('/', requireAuth, requireRole('ADMIN'), list).
export function requireRole(...roles: SystemRole[]): RequestHandler {
  return (req, _res, next) => {
    // A mistake in the route order must not let anyone in.
    if (!req.user) throw new UnauthorizedError(SAFE_MESSAGE);
    if (!roles.includes(req.user.systemRole)) throw new ForbiddenError();
    next();
  };
}
