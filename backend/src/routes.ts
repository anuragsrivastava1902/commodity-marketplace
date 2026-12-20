import { Router } from 'express';
import healthRoutes from './modules/health/health.routes';

// All API routes are added here. Each module has its own router.
const router = Router();

router.use('/health', healthRoutes);

export default router;
