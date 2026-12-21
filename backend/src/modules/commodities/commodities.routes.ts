import { Router } from 'express';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth';
import { publicLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import {
  createAttribute,
  createCommodity,
  getCommodity,
  listCommodities,
  updateAttribute,
  updateCommodity,
} from './commodities.controller';
import {
  attributeParamsSchema,
  commodityParamsSchema,
  createAttributeBodySchema,
  createCommodityBodySchema,
  listQuerySchema,
  updateAttributeBodySchema,
  updateCommodityBodySchema,
} from './commodities.schema';

const router = Router();

// The LIST is public: a visitor needs it for the "commodity" filter of the marketplace (Step 1.7).
// It holds only names, units and quality rules. A switched-off commodity is shown only to an admin
// with `includeInactive` (a visitor is not an admin). One commodity still needs a login.
router.get('/', publicLimiter, optionalAuth, validate({ query: listQuerySchema }), listCommodities);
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

// The quality details of a commodity. Admins only. There is no delete: switch off instead.
router.post(
  '/:id/attributes',
  requireAuth,
  requireRole('ADMIN'),
  validate({ params: commodityParamsSchema, body: createAttributeBodySchema }),
  createAttribute,
);
router.put(
  '/:id/attributes/:attributeId',
  requireAuth,
  requireRole('ADMIN'),
  validate({ params: attributeParamsSchema, body: updateAttributeBodySchema }),
  updateAttribute,
);

export default router;
