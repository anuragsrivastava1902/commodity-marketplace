import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { getCommodity, listCommodities } from './commodities.controller';
import { commodityParamsSchema, listQuerySchema } from './commodities.schema';

const router = Router();

// Any logged in person may read commodities (the website builds forms from them).
router.get('/', requireAuth, validate({ query: listQuerySchema }), listCommodities);
router.get('/:id', requireAuth, validate({ params: commodityParamsSchema }), getCommodity);

export default router;
