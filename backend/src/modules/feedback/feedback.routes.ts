import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { feedbackLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { createFeedback, listFeedback, updateStatus } from './feedback.controller';
import {
  createFeedbackBodySchema,
  feedbackParamsSchema,
  listFeedbackQuerySchema,
  updateFeedbackStatusBodySchema,
} from './feedback.schema';

const router = Router();

// Any logged-in person can send feedback (the limit is counted per person, so it comes after the login).
router.post(
  '/',
  requireAuth,
  feedbackLimiter,
  validate({ body: createFeedbackBodySchema }),
  createFeedback,
);

// Only an admin reads feedback. Login first, then the role, then the input.
router.get(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  validate({ query: listFeedbackQuerySchema }),
  listFeedback,
);

router.patch(
  '/:id/status',
  requireAuth,
  requireRole('ADMIN'),
  validate({ params: feedbackParamsSchema, body: updateFeedbackStatusBodySchema }),
  updateStatus,
);

export default router;
