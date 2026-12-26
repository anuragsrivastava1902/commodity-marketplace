import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { publicLimiter, pushSubscribeLimiter, pushTestLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { checkDevice, getConfig, sendTest, subscribe, unsubscribe } from './push.controller';
import { checkBodySchema, subscribeBodySchema, unsubscribeBodySchema } from './push.schema';

const router = Router();

// Public: the browser needs the public key and to know if push is on. It holds no secret.
router.get('/config', publicLimiter, getConfig);

// The rest needs a login. The limits are per person, so they come after the login check.
router.post(
  '/subscriptions',
  requireAuth,
  pushSubscribeLimiter,
  validate({ body: subscribeBodySchema }),
  subscribe,
);
// "Is this device saved for me?" (a POST, because the address is long). It changes nothing.
router.post('/subscriptions/check', requireAuth, validate({ body: checkBodySchema }), checkDevice);
router.delete(
  '/subscriptions',
  requireAuth,
  validate({ body: unsubscribeBodySchema }),
  unsubscribe,
);
router.post('/test', requireAuth, pushTestLimiter, sendTest);

export default router;
