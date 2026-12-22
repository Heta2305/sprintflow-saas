import { Router } from 'express';
import {
  createInvite,
  listMembers,
  removeMember,
  revokeInvite,
  updateMemberRole,
} from '../controllers/teamController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { requireRole } from '../middleware/requireRole.js';
import { tenantMiddleware } from '../middleware/tenantMiddleware.js';

const router = Router();

router.use(authMiddleware, tenantMiddleware);

router.get('/members', requireRole(['owner', 'admin', 'member', 'viewer']), listMembers);
router.post('/invites', requireRole(['owner', 'admin']), createInvite);
router.delete('/invites/:inviteId', requireRole(['owner', 'admin']), revokeInvite);
router.patch('/members/:userId/role', requireRole(['owner']), updateMemberRole);
router.delete('/members/:userId', requireRole(['owner', 'admin']), removeMember);

export default router;
