import { Router } from 'express';
import authRoutes from './modules/auth/auth.routes';
import commoditiesRoutes from './modules/commodities/commodities.routes';
import unitsRoutes from './modules/commodities/units.routes';
import contactTapsRoutes from './modules/contactTaps/contactTaps.routes';
import enquiriesRoutes from './modules/enquiries/enquiries.routes';
import feedbackRoutes from './modules/feedback/feedback.routes';
import healthRoutes from './modules/health/health.routes';
import listingsRoutes from './modules/listings/listings.routes';
import locationsRoutes from './modules/locations/locations.routes';
import organisationsRoutes from './modules/organisations/organisations.routes';
import pushRoutes from './modules/push/push.routes';
import requirementsRoutes from './modules/requirements/requirements.routes';
import sellersRoutes from './modules/sellers/sellers.routes';
import usersRoutes from './modules/users/users.routes';

// All API routes are added here. Each module has its own router.
const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/locations', locationsRoutes);
router.use('/organisations', organisationsRoutes);
router.use('/units', unitsRoutes);
router.use('/commodities', commoditiesRoutes);
router.use('/listings', listingsRoutes);
router.use('/sellers', sellersRoutes);
router.use('/requirements', requirementsRoutes);
router.use('/feedback', feedbackRoutes);
router.use('/contact-taps', contactTapsRoutes);
router.use('/enquiries', enquiriesRoutes);
router.use('/push', pushRoutes);

export default router;
