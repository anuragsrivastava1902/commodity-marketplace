import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { listUsers } from './users.controller';
import { listUsersQuerySchema } from './users.schema';

const router = Router();

// Login first, then the role, then the query. A person who is not allowed learns nothing.
router.get(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  validate({ query: listUsersQuerySchema }),
  listUsers,
);

export default router;
