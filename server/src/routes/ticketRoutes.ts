import { Router } from 'express';
import { convertTicketToTask, listTickets, updateTicketStatus } from '../controllers/ticketController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { requireRole } from '../middleware/requireRole.js';
import { tenantMiddleware } from '../middleware/tenantMiddleware.js';

const router = Router();

router.use(authMiddleware, tenantMiddleware);

router.get('/', listTickets);
router.patch('/:id/status', requireRole(['owner', 'admin', 'member']), updateTicketStatus);
router.post('/:id/convert-to-task', requireRole(['owner', 'admin', 'member']), convertTicketToTask);

export default router;
