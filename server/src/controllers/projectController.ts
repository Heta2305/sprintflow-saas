import type { NextFunction, Request, Response } from 'express';
import { Types } from 'mongoose';
import { FREE_PLAN_PROJECT_LIMIT } from '../config/plans.js';
import { AuditLog } from '../models/AuditLog.js';
import { Organization } from '../models/Organization.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { createProjectSchema } from '../validators/workspaceSchemas.js';

export async function listProjects(req: Request, res: Response, next: NextFunction): Promise<void> {
  const tenantId = req.tenant!.tenantId;

  try {
    const projects = await Project.find({ tenantId }).sort({ createdAt: -1 }).lean();
    res.json({
      projects: projects.map((p) => ({
        id: p._id.toString(),
        name: p.name,
        description: p.description,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function createProject(req: Request, res: Response, next: NextFunction): Promise<void> {
  const parsed = createProjectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const tenantId = req.tenant!.tenantId;
  const actorId = req.user!.userId;

  try {
    const [org, projectCount] = await Promise.all([
      Organization.findById(tenantId).select('plan').lean(),
      Project.countDocuments({ tenantId }),
    ]);

    if (!org) {
      res.status(404).json({ message: 'Workspace not found' });
      return;
    }

    if (org.plan === 'free' && projectCount >= FREE_PLAN_PROJECT_LIMIT) {
      res.status(403).json({ message: `Free plan allows up to ${FREE_PLAN_PROJECT_LIMIT} projects` });
      return;
    }

    const existingProject = await Project.findOne({
      tenantId,
      nameLower: parsed.data.name.trim().toLowerCase(),
    })
      .select('_id')
      .lean();

    if (existingProject) {
      res.status(409).json({ message: 'A project with this name already exists in this workspace' });
      return;
    }

    const project = await Project.create({
      tenantId,
      name: parsed.data.name,
      description: parsed.data.description,
    });

    await AuditLog.create({
      tenantId,
      actorId,
      action: 'project.created',
      target: project.name,
    });

    res.status(201).json({
      project: {
        id: project.id,
        name: project.name,
        description: project.description,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteProject(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { id } = req.params;
  if (!id || !Types.ObjectId.isValid(id)) {
    res.status(400).json({ message: 'Invalid project ID' });
    return;
  }

  const tenantId = req.tenant!.tenantId;
  const actorId = req.user!.userId;

  try {
    const project = await Project.findOneAndDelete({ _id: id, tenantId }).lean();
    if (!project) {
      res.status(404).json({ message: 'Project not found' });
      return;
    }

    await Promise.all([
      Task.deleteMany({ projectId: project._id, tenantId }),
      AuditLog.create({
        tenantId,
        actorId,
        action: 'project.deleted',
        target: project.name,
      }),
    ]);

    res.json({ message: 'Project deleted' });
  } catch (err) {
    next(err);
  }
}
