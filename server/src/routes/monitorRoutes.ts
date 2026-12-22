import { Router } from 'express';
import { checkMonitor, createMonitor, deleteMonitor, listMonitors } from '../controllers/monitorController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { requireRole } from '../middleware/requireRole.js';
import { tenantMiddleware } from '../middleware/tenantMiddleware.js';

const router = Router();

router.use(authMiddleware, tenantMiddleware);

router.get('/', listMonitors);
router.post('/', requireRole(['owner', 'admin']), createMonitor);
router.post('/:id/check', requireRole(['owner', 'admin', 'member']), checkMonitor);
router.delete('/:id', requireRole(['owner', 'admin']), deleteMonitor);

export default router;
