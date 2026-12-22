import { Router } from 'express';
import { createProject, deleteProject, listProjects } from '../controllers/projectController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { requireRole } from '../middleware/requireRole.js';
import { tenantMiddleware } from '../middleware/tenantMiddleware.js';
import taskRoutes from './taskRoutes.js';

const router = Router();

router.use(authMiddleware, tenantMiddleware);

router.get('/', listProjects);
router.post('/', requireRole(['owner', 'admin']), createProject);
router.delete('/:id', requireRole(['owner', 'admin']), deleteProject);

router.use('/:projectId/tasks', taskRoutes);

export default router;
