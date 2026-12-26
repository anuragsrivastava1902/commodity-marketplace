import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { contactTapLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { createTap, listTaps } from './contactTaps.controller';
import { createTapBodySchema, listTapsQuerySchema } from './contactTaps.schema';

const router = Router();

// A tap needs a login (the phone is shown to logged-in people only). The limit is per person.
router.post(
  '/',
  requireAuth,
  contactTapLimiter,
  validate({ body: createTapBodySchema }),
  createTap,
);

// Only an admin reads who tapped. Login first, then the role, then the query.
router.get(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  validate({ query: listTapsQuerySchema }),
  listTaps,
);

export default router;
