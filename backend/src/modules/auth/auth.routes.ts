import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { register } from './auth.controller';
import { registerBodySchema } from './auth.schema';

const router = Router();

router.post('/register', validate({ body: registerBodySchema }), register);

export default router;
