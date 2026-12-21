import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { createUnit, listUnits, updateUnit } from './commodities.controller';
import {
  createUnitBodySchema,
  listQuerySchema,
  unitParamsSchema,
  updateUnitBodySchema,
} from './commodities.schema';

const router = Router();

// Any logged in person may read units.
router.get('/', requireAuth, validate({ query: listQuerySchema }), listUnits);

// Only admins add and change units. There is no delete: a unit is switched off instead.
router.post(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  validate({ body: createUnitBodySchema }),
  createUnit,
);
router.put(
  '/:id',
  requireAuth,
  requireRole('ADMIN'),
  validate({ params: unitParamsSchema, body: updateUnitBodySchema }),
  updateUnit,
);

export default router;
