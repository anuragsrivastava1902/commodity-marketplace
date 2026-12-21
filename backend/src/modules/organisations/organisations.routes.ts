import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { createOrganisation, getMyOrganisation } from './organisations.controller';
import { createOrganisationBodySchema } from './organisations.schema';

const router = Router();

// Any logged-in person may set up a business (once) and read their own.
router.post('/', requireAuth, validate({ body: createOrganisationBodySchema }), createOrganisation);
router.get('/me', requireAuth, getMyOrganisation);

export default router;
