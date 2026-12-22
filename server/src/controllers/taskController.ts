import type { NextFunction, Request, Response } from 'express';
import { Types } from 'mongoose';
import { AuditLog } from '../models/AuditLog.js';
import { Project } from '../models/Project.js';
import { Task, type ITask } from '../models/Task.js';
import { createTaskSchema, taskQuerySchema, updateTaskSchema } from '../validators/workspaceSchemas.js';

function serializeTask(task: Pick<ITask, '_id' | 'projectId' | 'title' | 'status' | 'priority' | 'createdAt' | 'updatedAt'>) {
  return {
    id: task._id.toString(),
    projectId: task.projectId.toString(),
    title: task.title,
    status: task.status,
    priority: task.priority,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

async function ensureProjectInTenant(projectId: string | undefined, tenantId: Types.ObjectId, res: Response): Promise<boolean> {
  if (!projectId || !Types.ObjectId.isValid(projectId)) {
    res.status(400).json({ message: 'Invalid project ID' });
    return false;
  }

  const exists = await Project.exists({ _id: projectId, tenantId });
  if (!exists) {
    res.status(404).json({ message: 'Project not found' });
    return false;
  }

  return true;
}

export async function listTasks(req: Request, res: Response, next: NextFunction): Promise<void> {
  const tenantId = req.tenant!.tenantId;
  const { projectId } = req.params;

  const queryParsed = taskQuerySchema.safeParse(req.query);
  if (!queryParsed.success) {
    res.status(400).json({ message: 'Invalid query filters', errors: queryParsed.error.flatten().fieldErrors });
    return;
  }

  try {
    if (!(await ensureProjectInTenant(projectId, tenantId, res))) return;

    const filter: Record<string, unknown> = { tenantId, projectId };
    if (queryParsed.data.status) filter.status = queryParsed.data.status;
    if (queryParsed.data.priority) filter.priority = queryParsed.data.priority;

    const tasks = await Task.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ tasks: tasks.map(serializeTask) });
  } catch (err) {
    next(err);
  }
}

export async function createTask(req: Request, res: Response, next: NextFunction): Promise<void> {
  const parsed = createTaskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const tenantId = req.tenant!.tenantId;
  const actorId = req.user!.userId;
  const { projectId } = req.params;

  try {
    if (!(await ensureProjectInTenant(projectId, tenantId, res))) return;

    const task = await Task.create({
      tenantId,
      projectId,
      title: parsed.data.title,
      status: parsed.data.status,
      priority: parsed.data.priority,
    });

    await AuditLog.create({
      tenantId,
      actorId,
      action: 'task.created',
      target: task.title,
    });

    res.status(201).json({ task: serializeTask(task) });
  } catch (err) {
    next(err);
  }
}

export async function updateTask(req: Request, res: Response, next: NextFunction): Promise<void> {
  const parsed = updateTaskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const { projectId, taskId } = req.params;
  if (!taskId || !Types.ObjectId.isValid(taskId)) {
    res.status(400).json({ message: 'Invalid task ID' });
    return;
  }

  const tenantId = req.tenant!.tenantId;
  const actorId = req.user!.userId;

  try {
    if (!(await ensureProjectInTenant(projectId, tenantId, res))) return;

    const task = await Task.findOneAndUpdate(
      { _id: taskId, projectId, tenantId },
      { $set: parsed.data },
      { new: true, runValidators: true }
    ).lean();

    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    await AuditLog.create({
      tenantId,
      actorId,
      action: 'task.updated',
      target: task.title,
    });

    res.json({ task: serializeTask(task) });
  } catch (err) {
    next(err);
  }
}

export async function deleteTask(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { projectId, taskId } = req.params;
  if (!taskId || !Types.ObjectId.isValid(taskId)) {
    res.status(400).json({ message: 'Invalid task ID' });
    return;
  }

  const tenantId = req.tenant!.tenantId;
  const actorId = req.user!.userId;

  try {
    if (!(await ensureProjectInTenant(projectId, tenantId, res))) return;

    const task = await Task.findOneAndDelete({ _id: taskId, projectId, tenantId }).lean();
    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    await AuditLog.create({
      tenantId,
      actorId,
      action: 'task.deleted',
      target: task.title,
    });

    res.json({ message: 'Task deleted' });
  } catch (err) {
    next(err);
  }
}
