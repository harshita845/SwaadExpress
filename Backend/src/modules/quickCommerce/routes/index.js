import { Router } from 'express';
import { adminRoutes } from './admin.routes.js';
import { customerRoutes, publicRoutes } from './customer.routes.js';
import { deliveryRoutes } from './delivery.routes.js';
import { sellerRoutes } from './seller.routes.js';

/** Mounted at /api/v1/grocery. */
const router = Router();
router.use('/admin', adminRoutes);
router.use('/seller', sellerRoutes);
router.use('/delivery', deliveryRoutes);
router.use('/user', customerRoutes);
router.use('/', publicRoutes);
export default router;
