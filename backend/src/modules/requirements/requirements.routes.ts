import { Router } from 'express';
import { optionalAuth, requireAuth } from '../../middleware/auth';
import { publicLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import {
  browseRequirements,
  closeRequirement,
  createRequirement,
  getHistory,
  getRequirement,
  listMyRequirements,
  pauseRequirement,
  renewRequirement,
  resumeRequirement,
  updateRequirement,
} from './requirements.controller';
import {
  browseRequirementsQuerySchema,
  createRequirementBodySchema,
  myRequirementsQuerySchema,
  renewRequirementBodySchema,
  requirementParamsSchema,
  updateRequirementBodySchema,
} from './requirements.schema';

const router = Router();
const params = validate({ params: requirementParamsSchema });

// PUBLIC (a visitor can use them): the list and one requirement. A logged-in person also gets
// the phone of the buyer. The rest needs a login and belongs to the owner business.
router.get(
  '/',
  publicLimiter,
  optionalAuth,
  validate({ query: browseRequirementsQuerySchema }),
  browseRequirements,
);
// "/mine" must come BEFORE "/:id", or "mine" would be read as an id.
router.get(
  '/mine',
  requireAuth,
  validate({ query: myRequirementsQuerySchema }),
  listMyRequirements,
);
router.get('/:id', publicLimiter, optionalAuth, params, getRequirement);

router.post('/', requireAuth, validate({ body: createRequirementBodySchema }), createRequirement);
router.put(
  '/:id',
  requireAuth,
  validate({ params: requirementParamsSchema, body: updateRequirementBodySchema }),
  updateRequirement,
);
router.post('/:id/pause', requireAuth, params, pauseRequirement);
router.post('/:id/resume', requireAuth, params, resumeRequirement);
router.post('/:id/close', requireAuth, params, closeRequirement);
router.post(
  '/:id/renew',
  requireAuth,
  validate({ params: requirementParamsSchema, body: renewRequirementBodySchema }),
  renewRequirement,
);
router.get('/:id/history', requireAuth, params, getHistory);

export default router;
