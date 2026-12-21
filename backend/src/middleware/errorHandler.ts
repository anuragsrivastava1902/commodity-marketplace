import type { ErrorRequestHandler } from 'express';
import { AppError, TooManyRequestsError } from '../utils/errors';
import { sendError } from '../utils/response';

// The only place in the app that sends error responses.
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof AppError) {
    if (err instanceof TooManyRequestsError && err.retryAfterSeconds) {
      res.setHeader('Retry-After', String(err.retryAfterSeconds));
    }
    return sendError(res, err.status, err.code, err.message, err.details);
  }

  // Errors from the body parser (bad JSON, body too big).
  const type = (err as { type?: string }).type;
  if (type === 'entity.parse.failed') {
    return sendError(res, 400, 'INVALID_JSON', 'The request body is not valid JSON');
  }
  if (type === 'entity.too.large') {
    return sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'The request body is too large');
  }

  // Unknown error: log the real reason, show a safe message.
  req.log.error({ err }, 'Unhandled error');
  return sendError(res, 500, 'INTERNAL_ERROR', 'Something went wrong. Please try again later.');
};
