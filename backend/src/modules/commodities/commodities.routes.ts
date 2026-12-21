import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import {
  createCommodity,
  getCommodity,
  listCommodities,
  updateCommodity,
} from './commodities.controller';
import {
  commodityParamsSchema,
  createCommodityBodySchema,
  listQuerySchema,
  updateCommodityBodySchema,
} from './commodities.schema';

const router = Router();

// Any logged in person may read commodities (the website builds forms from them).
router.get('/', requireAuth, validate({ query: listQuerySchema }), listCommodities);
router.get('/:id', requireAuth, validate({ params: commodityParamsSchema }), getCommodity);

// Only admins add and change commodities. There is no delete: a commodity is switched off instead.
router.post(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  validate({ body: createCommodityBodySchema }),
  createCommodity,
);
router.put(
  '/:id',
  requireAuth,
  requireRole('ADMIN'),
  validate({ params: commodityParamsSchema, body: updateCommodityBodySchema }),
  updateCommodity,
);

export default router;
