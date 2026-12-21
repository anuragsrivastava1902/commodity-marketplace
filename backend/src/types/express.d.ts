// Adds our own fields to Express's request type.
declare global {
  namespace Express {
    interface Request {
      // Query and params after they were checked by the `validate` middleware.
      validated?: { query?: unknown; params?: unknown };
    }
  }
}

export {};
