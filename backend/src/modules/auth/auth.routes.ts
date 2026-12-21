import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { loginLimiter, registerLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { login, me, register } from './auth.controller';
import { loginBodySchema, registerBodySchema } from './auth.schema';

const router = Router();

router.post('/register', registerLimiter, validate({ body: registerBodySchema }), register);

router.post('/login', loginLimiter, validate({ body: loginBodySchema }), login);

router.get('/me', requireAuth, me);

export default router;
