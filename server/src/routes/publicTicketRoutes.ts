import { Router } from 'express';
import { createPublicTicket, getPublicOrgInfo } from '../controllers/publicTicketController.js';

const router = Router();

router.get('/:slug/info', getPublicOrgInfo);
router.post('/:slug/tickets', createPublicTicket);

export default router;
