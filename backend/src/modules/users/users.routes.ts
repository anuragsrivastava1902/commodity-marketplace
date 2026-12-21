import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { getMe, listUsers, updateMe } from './users.controller';
import { listUsersQuerySchema, updateProfileBodySchema } from './users.schema';

const router = Router();

// Login first, then the role, then the query. A person who is not allowed learns nothing.
router.get(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  validate({ query: listUsersQuerySchema }),
  listUsers,
);

// "/me" is listed before anything with an id, so it is never taken as an id.
router.get('/me', requireAuth, getMe);
router.put('/me', requireAuth, validate({ body: updateProfileBodySchema }), updateMe);

export default router;
