import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import {
  cancelListing,
  createListing,
  getHistory,
  getListing,
  listMyListings,
  publishListing,
  updateListing,
} from './listings.controller';
import {
  createListingBodySchema,
  listingParamsSchema,
  myListingsQuerySchema,
  updateListingBodySchema,
} from './listings.schema';

const router = Router();

// Every route needs a login. A listing belongs to the business of the person; the services
// check that. There is no delete: a seller cancels a listing instead.
// `/mine` must come BEFORE `/:id`, or "mine" would be read as an id.
router.get('/mine', requireAuth, validate({ query: myListingsQuerySchema }), listMyListings);
router.get('/:id', requireAuth, validate({ params: listingParamsSchema }), getListing);
router.post('/', requireAuth, validate({ body: createListingBodySchema }), createListing);
router.put(
  '/:id',
  requireAuth,
  validate({ params: listingParamsSchema, body: updateListingBodySchema }),
  updateListing,
);
router.post('/:id/publish', requireAuth, validate({ params: listingParamsSchema }), publishListing);
router.post('/:id/cancel', requireAuth, validate({ params: listingParamsSchema }), cancelListing);
router.get('/:id/history', requireAuth, validate({ params: listingParamsSchema }), getHistory);

export default router;
