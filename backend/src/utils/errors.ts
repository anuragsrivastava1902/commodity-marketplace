// An error we expect and know how to explain to the user.
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details: unknown[] = [],
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Invalid input', details: unknown[] = []) {
    super(400, 'VALIDATION_ERROR', message, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'You must log in') {
    super(401, 'UNAUTHORIZED', message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You are not allowed to do this') {
    super(403, 'FORBIDDEN', message);
  }
}

// 429. `retryAfterSeconds` becomes the Retry-After header (see errorHandler).
export class TooManyRequestsError extends AppError {
  constructor(
    message = 'Too many tries. Please wait a little and try again.',
    public readonly retryAfterSeconds?: number,
  ) {
    super(429, 'TOO_MANY_REQUESTS', message);
  }
}

// 403 with its own code, so the website can say "your account is disabled".
export class AccountDisabledError extends AppError {
  constructor(message = 'This account is disabled. Please contact support.') {
    super(403, 'ACCOUNT_DISABLED', message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Not found') {
    super(404, 'NOT_FOUND', message);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'This already exists', details: unknown[] = []) {
    super(409, 'CONFLICT', message, details);
  }
}
