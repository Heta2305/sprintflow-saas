import type { NextFunction, Request, Response } from 'express';
import { Types } from 'mongoose';
import { FREE_PLAN_MONITOR_LIMIT } from '../config/plans.js';
import { AuditLog } from '../models/AuditLog.js';
import { Monitor, type IMonitor } from '../models/Monitor.js';
import { Organization } from '../models/Organization.js';
import { createMonitorSchema } from '../validators/phase3Schemas.js';
import { pingMonitor } from '../workers/uptimeWorker.js';

function serializeMonitor(
  monitor: Pick<
    IMonitor,
    '_id' | 'name' | 'url' | 'status' | 'lastCheckedAt' | 'lastResponseMs' | 'lastError' | 'createdAt' | 'updatedAt'
  >
) {
  return {
    id: monitor._id.toString(),
    name: monitor.name,
    url: monitor.url,
    status: monitor.status,
    lastCheckedAt: monitor.lastCheckedAt,
    lastResponseMs: monitor.lastResponseMs,
    lastError: monitor.lastError,
    createdAt: monitor.createdAt,
    updatedAt: monitor.updatedAt,
  };
}

export async function listMonitors(req: Request, res: Response, next: NextFunction): Promise<void> {
  const tenantId = req.tenant!.tenantId;

  try {
    const monitors = await Monitor.find({ tenantId }).sort({ createdAt: -1 }).lean();
    res.json({ monitors: monitors.map(serializeMonitor) });
  } catch (err) {
    next(err);
  }
}

export async function createMonitor(req: Request, res: Response, next: NextFunction): Promise<void> {
  const parsed = createMonitorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const tenantId = req.tenant!.tenantId;
  const actorId = req.user!.userId;

  try {
    const [org, monitorCount] = await Promise.all([
      Organization.findById(tenantId).select('plan').lean(),
      Monitor.countDocuments({ tenantId }),
    ]);

    if (!org) {
      res.status(404).json({ message: 'Workspace not found' });
      return;
    }

    if (org.plan === 'free' && monitorCount >= FREE_PLAN_MONITOR_LIMIT) {
      res.status(403).json({ message: `Free plan allows up to ${FREE_PLAN_MONITOR_LIMIT} monitors` });
      return;
    }

    const existingMonitor = await Monitor.findOne({
      tenantId,
      url: parsed.data.url.trim(),
    })
      .select('_id')
      .lean();

    if (existingMonitor) {
      res.status(409).json({ message: 'A monitor with this URL already exists in this workspace' });
      return;
    }

    const monitor = await Monitor.create({
      tenantId,
      name: parsed.data.name,
      url: parsed.data.url,
    });

    await pingMonitor(monitor, actorId);

    await AuditLog.create({
      tenantId,
      actorId,
      action: 'monitor.created',
      target: monitor.name,
    });

    res.status(201).json({ monitor: serializeMonitor(monitor) });
  } catch (err) {
    next(err);
  }
}

export async function checkMonitor(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { id } = req.params;
  if (!id || !Types.ObjectId.isValid(id)) {
    res.status(400).json({ message: 'Invalid monitor ID' });
    return;
  }

  const tenantId = req.tenant!.tenantId;
  const actorId = req.user!.userId;

  try {
    const monitor = await Monitor.findOne({ _id: id, tenantId });
    if (!monitor) {
      res.status(404).json({ message: 'Monitor not found' });
      return;
    }

    await pingMonitor(monitor, actorId);
    res.json({ monitor: serializeMonitor(monitor) });
  } catch (err) {
    next(err);
  }
}

export async function deleteMonitor(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { id } = req.params;
  if (!id || !Types.ObjectId.isValid(id)) {
    res.status(400).json({ message: 'Invalid monitor ID' });
    return;
  }

  const tenantId = req.tenant!.tenantId;
  const actorId = req.user!.userId;

  try {
    const monitor = await Monitor.findOneAndDelete({ _id: id, tenantId }).lean();
    if (!monitor) {
      res.status(404).json({ message: 'Monitor not found' });
      return;
    }

    await AuditLog.create({
      tenantId,
      actorId,
      action: 'monitor.deleted',
      target: monitor.name,
    });

    res.json({ message: 'Monitor deleted' });
  } catch (err) {
    next(err);
  }
}
