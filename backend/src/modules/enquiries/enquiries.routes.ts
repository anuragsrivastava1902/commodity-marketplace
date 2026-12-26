import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { enquiryDayLimiter, enquiryHourLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import {
  close,
  createEnquiry,
  getAttention,
  getEnquiry,
  listEnquiries,
  respond,
} from './enquiries.controller';
import {
  createEnquiryBodySchema,
  enquiryParamsSchema,
  listEnquiriesQuerySchema,
  respondBodySchema,
} from './enquiries.schema';

const router = Router();
const params = validate({ params: enquiryParamsSchema });

// Everything needs a login. The limits are per person, so they come after the login check.
router.post(
  '/',
  requireAuth,
  enquiryHourLimiter,
  enquiryDayLimiter,
  validate({ body: createEnquiryBodySchema }),
  createEnquiry,
);
router.get('/', requireAuth, validate({ query: listEnquiriesQuerySchema }), listEnquiries);
// "/attention" is listed before "/:id", so it is never taken as an id.
router.get('/attention', requireAuth, getAttention);
router.get('/:id', requireAuth, params, getEnquiry);
router.post(
  '/:id/respond',
  requireAuth,
  validate({ params: enquiryParamsSchema, body: respondBodySchema }),
  respond,
);
router.post('/:id/close', requireAuth, params, close);

export default router;
