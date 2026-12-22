import { Router } from 'express';
import {
  createCheckoutSession,
  downgradePlan,
  getBillingStatus,
  getPaymentHistory,
  verifyCheckout,
} from '../controllers/billingController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { requireRole } from '../middleware/requireRole.js';
import { tenantMiddleware } from '../middleware/tenantMiddleware.js';

const router = Router();

router.use(authMiddleware, tenantMiddleware);

router.get('/status', requireRole(['owner', 'admin', 'member', 'viewer']), getBillingStatus);
router.get('/payments', requireRole(['owner', 'admin']), getPaymentHistory);
router.post('/checkout', requireRole(['owner']), createCheckoutSession);
router.post('/verify', requireRole(['owner']), verifyCheckout);
router.post('/downgrade', requireRole(['owner']), downgradePlan);

export default router;
