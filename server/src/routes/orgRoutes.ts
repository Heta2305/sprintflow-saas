import { Router } from 'express';
import { createOrg, listUserOrgs, switchOrg } from '../controllers/orgController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authMiddleware);

router.get('/', listUserOrgs);
router.post('/', createOrg);
router.post('/switch', switchOrg);

export default router;
