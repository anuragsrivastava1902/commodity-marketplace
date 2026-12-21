import { Router } from 'express';
import authRoutes from './modules/auth/auth.routes';
import healthRoutes from './modules/health/health.routes';
import locationsRoutes from './modules/locations/locations.routes';
import organisationsRoutes from './modules/organisations/organisations.routes';
import usersRoutes from './modules/users/users.routes';

// All API routes are added here. Each module has its own router.
const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/locations', locationsRoutes);
router.use('/organisations', organisationsRoutes);

export default router;
