import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { env } from '../config/env';
import { TooManyRequestsError } from '../utils/errors';

interface LimiterOptions {
  windowMs: number;
  limit: number;
  keyGenerator: (req: Request) => string;
  // true = only count requests that failed (status 400 or more)
  onlyCountFailures?: boolean;
}

function createLimiter({ windowMs, limit, keyGenerator, onlyCountFailures }: LimiterOptions) {
  return rateLimit({
    windowMs,
    limit,
    keyGenerator,
    skip: () => !env.RATE_LIMIT_ENABLED,
    skipSuccessfulRequests: onlyCountFailures ?? false,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    // Our own error format, with the Retry-After header.
    handler: (req, _res, next) => {
      const info = (req as Request & { rateLimit?: { resetTime?: Date } }).rateLimit;
      const resetTime = info?.resetTime?.getTime() ?? Date.now() + windowMs;
      const seconds = Math.max(1, Math.ceil((resetTime - Date.now()) / 1000));
      next(new TooManyRequestsError(undefined, seconds));
    },
  });
}

function ipOf(req: Request) {
  return ipKeyGenerator(req.ip ?? '');
}

// Login: 10 FAILED tries in 15 minutes for the same IP and the same phone number.
// The phone is in the key, so one person who mistypes does not block everyone who shares
// the same IP (a whole village can share one phone network).
export const loginLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  onlyCountFailures: true,
  keyGenerator: (req) => {
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.slice(0, 20) : 'none';
    return `${ipOf(req)}|${phone}`;
  },
});

// Register: 20 accounts per hour for the same IP.
export const registerLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  keyGenerator: ipOf,
});

// The public marketplace (list and one listing): 300 requests per 5 minutes for the same IP.
// It is generous on purpose, because a whole village can share one phone network. The phone number
// is not in a visitor's answer, so this limit is only about load.
export const publicLimiter = createLimiter({
  windowMs: 5 * 60 * 1000,
  limit: 300,
  keyGenerator: ipOf,
});

// Feedback: 10 messages per hour for the same person. It is used after the login check, so the key
// is the person (not the IP, because a whole village can share one phone network).
export const feedbackLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => (req.user ? `user:${req.user.id}` : ipOf(req)),
});

// Phone taps: 60 per hour for the same person (used after the login check).
export const contactTapLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 60,
  keyGenerator: (req) => (req.user ? `user:${req.user.id}` : ipOf(req)),
});

// Enquiries: 10 per hour and 20 per day for the same person (used after the login check).
export const enquiryHourLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => (req.user ? `user:${req.user.id}` : ipOf(req)),
});

export const enquiryDayLimiter = createLimiter({
  windowMs: 24 * 60 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => (req.user ? `user:${req.user.id}` : ipOf(req)),
});

// Push alerts: turning alerts on is limited to 20 per hour and a test alert to 3 per hour for the
// same person (used after the login check).
export const pushSubscribeLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => (req.user ? `user:${req.user.id}` : ipOf(req)),
});

export const pushTestLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  keyGenerator: (req) => (req.user ? `user:${req.user.id}` : ipOf(req)),
});
