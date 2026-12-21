import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { createLocation, getLocation, listLocations, updateLocation } from './locations.controller';
import {
  createLocationBodySchema,
  listLocationsQuerySchema,
  locationParamsSchema,
  updateLocationBodySchema,
} from './locations.schema';

const router = Router();

// Any logged in user may read places (the website needs them for dropdowns).
router.get('/', requireAuth, validate({ query: listLocationsQuerySchema }), listLocations);
router.get('/:id', requireAuth, validate({ params: locationParamsSchema }), getLocation);

// Only admins add and change places. There is no delete: a place is switched off instead.
router.post(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  validate({ body: createLocationBodySchema }),
  createLocation,
);
router.put(
  '/:id',
  requireAuth,
  requireRole('ADMIN'),
  validate({ params: locationParamsSchema, body: updateLocationBodySchema }),
  updateLocation,
);

export default router;
