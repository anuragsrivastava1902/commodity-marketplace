// Adds our own fields to Express's request type.
import type { PublicUser } from '../modules/auth/auth.mapper';

declare global {
  namespace Express {
    interface Request {
      // Query and params after they were checked by the `validate` middleware.
      // The logged-in user. Set by the `requireAuth` middleware.
      user?: PublicUser;
      validated?: { query?: unknown; params?: unknown };
    }
  }
}

export {};
