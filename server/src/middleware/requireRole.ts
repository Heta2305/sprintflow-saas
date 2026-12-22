import type { NextFunction, Request, Response } from 'express';
import type { MembershipRole } from '../types/express.js';

export function requireRole(allowedRoles: MembershipRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.tenant) {
      res.status(403).json({ message: 'Tenant context missing' });
      return;
    }

    if (!allowedRoles.includes(req.tenant.role)) {
      res.status(403).json({ message: 'Insufficient permissions' });
      return;
    }

    next();
  };
}
