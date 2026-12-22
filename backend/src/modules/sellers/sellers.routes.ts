import { Router } from 'express';
import { optionalAuth } from '../../middleware/auth';
import { publicLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { getSeller } from './sellers.controller';
import { sellerParamsSchema } from './sellers.schema';

const router = Router();

// PUBLIC, like the marketplace. A logged-in person also gets the phone.
router.get(
  '/:id',
  publicLimiter,
  optionalAuth,
  validate({ params: sellerParamsSchema }),
  getSeller,
);

export default router;
