import { Router } from 'express';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth';
import { publicLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { createLocation, getLocation, listLocations, updateLocation } from './locations.controller';
import {
  createLocationBodySchema,
  listLocationsQuerySchema,
  locationParamsSchema,
  updateLocationBodySchema,
} from './locations.schema';

const router = Router();

// Reading places is PUBLIC: a visitor needs them for the place filter of the marketplace
// (Step 1.7). Place names are public geography. A switched-off place is shown only to an admin
// with `includeInactive`. A wrong token is still a 401. Writing needs an admin (below).
router.get(
  '/',
  publicLimiter,
  optionalAuth,
  validate({ query: listLocationsQuerySchema }),
  listLocations,
);
router.get(
  '/:id',
  publicLimiter,
  optionalAuth,
  validate({ params: locationParamsSchema }),
  getLocation,
);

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
