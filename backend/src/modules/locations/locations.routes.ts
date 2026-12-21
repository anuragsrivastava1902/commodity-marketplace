import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { getLocation, listLocations } from './locations.controller';
import { listLocationsQuerySchema, locationParamsSchema } from './locations.schema';

const router = Router();

// Any logged in user may read places (the website needs them for dropdowns).
router.get('/', requireAuth, validate({ query: listLocationsQuerySchema }), listLocations);
router.get('/:id', requireAuth, validate({ params: locationParamsSchema }), getLocation);

export default router;
