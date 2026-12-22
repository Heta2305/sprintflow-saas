import { Router } from 'express';
import { generateTasks } from '../controllers/aiController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { requireRole } from '../middleware/requireRole.js';
import { tenantMiddleware } from '../middleware/tenantMiddleware.js';

const router = Router();

router.use(authMiddleware, tenantMiddleware);

router.post('/generate-tasks', requireRole(['owner', 'admin', 'member']), generateTasks);

export default router;
