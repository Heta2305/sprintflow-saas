import type { NextFunction, Request, Response } from 'express';
import { User } from '../models/User.js';

export async function tenantMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required' });
    return;
  }

  try {
    const user = await User.findById(req.user.userId).select('memberships').lean();
    if (!user) {
      res.status(401).json({ message: 'User not found' });
      return;
    }

    const membership = user.memberships.find((m) => m.tenantId.equals(req.user!.activeTenantId));
    if (!membership) {
      res.status(403).json({ message: 'No access to this workspace' });
      return;
    }

    req.tenant = {
      tenantId: membership.tenantId,
      role: membership.role,
    };
    next();
  } catch (err) {
    next(err);
  }
}
