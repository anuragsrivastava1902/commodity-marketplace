import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { login, register } from './auth.controller';
import { loginBodySchema, registerBodySchema } from './auth.schema';

const router = Router();

router.post('/register', validate({ body: registerBodySchema }), register);

router.post('/login', validate({ body: loginBodySchema }), login);

export default router;
