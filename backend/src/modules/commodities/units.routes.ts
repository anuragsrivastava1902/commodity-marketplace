import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { listUnits } from './commodities.controller';
import { listQuerySchema } from './commodities.schema';

const router = Router();

// Any logged in person may read units.
router.get('/', requireAuth, validate({ query: listQuerySchema }), listUnits);

export default router;
