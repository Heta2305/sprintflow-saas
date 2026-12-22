import { Router } from 'express';
import { listAuditLogs } from '../controllers/auditLogController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { requireRole } from '../middleware/requireRole.js';
import { tenantMiddleware } from '../middleware/tenantMiddleware.js';

const router = Router();

router.use(authMiddleware, tenantMiddleware, requireRole(['owner', 'admin']));

router.get('/', listAuditLogs);

export default router;
