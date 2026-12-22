import type { NextFunction, Request, Response } from 'express';
import { AuditLog } from '../models/AuditLog.js';

interface PopulatedActor {
  _id: { toString(): string };
  name: string;
  email: string;
}

export async function listAuditLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
  const tenantId = req.tenant!.tenantId;

  try {
    const logs = await AuditLog.find({ tenantId })
      .sort({ timestamp: -1 })
      .limit(50)
      .populate<{ actorId: PopulatedActor | null }>('actorId', 'name email')
      .lean();

    res.json({
      logs: logs.map((entry) => ({
        id: entry._id.toString(),
        actor: entry.actorId
          ? { id: entry.actorId._id.toString(), name: entry.actorId.name, email: entry.actorId.email }
          : { id: 'system', name: 'System', email: '' },
        action: entry.action,
        target: entry.target,
        timestamp: entry.timestamp,
      })),
    });
  } catch (err) {
    next(err);
  }
}
