import { Router } from 'express';
import { optionalAuth, requireAuth } from '../../middleware/auth';
import { publicLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import {
  browseListings,
  cancelListing,
  countMyListings,
  createListing,
  getHistory,
  getListing,
  listMyListings,
  publishListing,
  renewListing,
  updateListing,
} from './listings.controller';
import {
  browseQuerySchema,
  createListingBodySchema,
  listingParamsSchema,
  myListingsQuerySchema,
  renewListingBodySchema,
  updateListingBodySchema,
} from './listings.schema';

const router = Router();

// Two routes are PUBLIC (a visitor can use them): the marketplace list and one listing. They use
// optionalAuth, so a logged-in person gets more (the seller's phone). Every other route needs a
// login. A listing belongs to the business of the person; the services check that. There is no
// delete: a seller cancels a listing instead.
// `/mine` and `/mine/counts` must come BEFORE `/:id`, or "mine" would be read as an id.
router.get(
  '/',
  publicLimiter,
  optionalAuth,
  validate({ query: browseQuerySchema }),
  browseListings,
);
router.get('/mine', requireAuth, validate({ query: myListingsQuerySchema }), listMyListings);
router.get('/mine/counts', requireAuth, countMyListings);
router.get(
  '/:id',
  publicLimiter,
  optionalAuth,
  validate({ params: listingParamsSchema }),
  getListing,
);
router.post('/', requireAuth, validate({ body: createListingBodySchema }), createListing);
router.put(
  '/:id',
  requireAuth,
  validate({ params: listingParamsSchema, body: updateListingBodySchema }),
  updateListing,
);
router.post('/:id/publish', requireAuth, validate({ params: listingParamsSchema }), publishListing);
router.post('/:id/cancel', requireAuth, validate({ params: listingParamsSchema }), cancelListing);
router.post(
  '/:id/renew',
  requireAuth,
  validate({ params: listingParamsSchema, body: renewListingBodySchema }),
  renewListing,
);
router.get('/:id/history', requireAuth, validate({ params: listingParamsSchema }), getHistory);

export default router;
