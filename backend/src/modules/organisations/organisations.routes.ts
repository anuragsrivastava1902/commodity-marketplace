import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import {
  createOrganisation,
  getMyOrganisation,
  updateOrganisation,
} from './organisations.controller';
import {
  createOrganisationBodySchema,
  organisationParamsSchema,
  updateOrganisationBodySchema,
} from './organisations.schema';

const router = Router();

// Any logged-in person may set up a business (once) and read their own.
router.post('/', requireAuth, validate({ body: createOrganisationBodySchema }), createOrganisation);
router.get('/me', requireAuth, getMyOrganisation);

// Only an owner may change the business (checked in the service with assertOwner).
router.put(
  '/:id',
  requireAuth,
  validate({ params: organisationParamsSchema, body: updateOrganisationBodySchema }),
  updateOrganisation,
);

export default router;
