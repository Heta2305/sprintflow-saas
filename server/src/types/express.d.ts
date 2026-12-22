import type { Types } from 'mongoose';

export type MembershipRole = 'owner' | 'admin' | 'member' | 'viewer';

declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: Types.ObjectId;
        activeTenantId: Types.ObjectId;
      };
      tenant?: {
        tenantId: Types.ObjectId;
        role: MembershipRole;
      };
    }
  }
}

export {};
