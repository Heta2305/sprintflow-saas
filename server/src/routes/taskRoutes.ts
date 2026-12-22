import { Router } from 'express';
import { createTask, deleteTask, listTasks, updateTask } from '../controllers/taskController.js';
import { requireRole } from '../middleware/requireRole.js';

const router = Router({ mergeParams: true });

router.get('/', listTasks);
router.post('/', requireRole(['owner', 'admin', 'member']), createTask);
router.patch('/:taskId', requireRole(['owner', 'admin', 'member']), updateTask);
router.delete('/:taskId', requireRole(['owner', 'admin']), deleteTask);

export default router;
