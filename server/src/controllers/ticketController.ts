import type { NextFunction, Request, Response } from 'express';
import { Types } from 'mongoose';
import { AuditLog } from '../models/AuditLog.js';
import { Project } from '../models/Project.js';
import { Task, type ITask } from '../models/Task.js';
import { Ticket, type ITicket } from '../models/Ticket.js';
import { convertToTaskSchema, ticketQuerySchema, updateTicketStatusSchema } from '../validators/ticketSchemas.js';

function serializeTicket(
  ticket: Pick<
    ITicket,
    '_id' | 'customerName' | 'customerEmail' | 'subject' | 'description' | 'priority' | 'status' | 'slaDueAt' | 'linkedTaskId' | 'createdAt' | 'updatedAt'
  >
) {
  return {
    id: ticket._id.toString(),
    customerName: ticket.customerName,
    customerEmail: ticket.customerEmail,
    subject: ticket.subject,
    description: ticket.description,
    priority: ticket.priority,
    status: ticket.status,
    slaDueAt: ticket.slaDueAt,
    linkedTaskId: ticket.linkedTaskId ? ticket.linkedTaskId.toString() : undefined,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
  };
}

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

export async function listTickets(req: Request, res: Response, next: NextFunction): Promise<void> {
  const queryParsed = ticketQuerySchema.safeParse(req.query);
  if (!queryParsed.success) {
    res.status(400).json({ message: 'Invalid query filters', errors: queryParsed.error.flatten().fieldErrors });
    return;
  }

  const tenantId = req.tenant!.tenantId;
  const filter: Record<string, unknown> = { tenantId };
  if (queryParsed.data.status) filter.status = queryParsed.data.status;

  try {
    const tickets = await Ticket.find(filter).sort({ slaDueAt: 1 }).lean();
    res.json({ tickets: tickets.map(serializeTicket) });
  } catch (err) {
    next(err);
  }
}

export async function updateTicketStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { id } = req.params;
  if (!id || !Types.ObjectId.isValid(id)) {
    res.status(400).json({ message: 'Invalid ticket ID' });
    return;
  }

  const parsed = updateTicketStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const tenantId = req.tenant!.tenantId;
  const actorId = req.user!.userId;

  try {
    const ticket = await Ticket.findOneAndUpdate(
      { _id: id, tenantId },
      { $set: { status: parsed.data.status } },
      { new: true, runValidators: true }
    ).lean();

    if (!ticket) {
      res.status(404).json({ message: 'Ticket not found' });
      return;
    }

    await AuditLog.create({
      tenantId,
      actorId,
      action: 'ticket.status_updated',
      target: `${ticket.subject} -> ${ticket.status}`,
    });

    res.json({ ticket: serializeTicket(ticket) });
  } catch (err) {
    next(err);
  }
}

export async function convertTicketToTask(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { id } = req.params;
  if (!id || !Types.ObjectId.isValid(id)) {
    res.status(400).json({ message: 'Invalid ticket ID' });
    return;
  }

  const parsed = convertToTaskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const { projectId } = parsed.data;
  if (!Types.ObjectId.isValid(projectId)) {
    res.status(400).json({ message: 'Invalid project ID' });
    return;
  }

  const tenantId = req.tenant!.tenantId;
  const actorId = req.user!.userId;

  try {
    const [projectExists, ticket] = await Promise.all([
      Project.exists({ _id: projectId, tenantId }),
      Ticket.findOne({ _id: id, tenantId }),
    ]);

    if (!projectExists) {
      res.status(404).json({ message: 'Project not found' });
      return;
    }

    if (!ticket) {
      res.status(404).json({ message: 'Ticket not found' });
      return;
    }

    if (ticket.linkedTaskId) {
      res.status(409).json({ message: 'Ticket is already linked to a task' });
      return;
    }

    const task = await Task.create({
      tenantId,
      projectId,
      title: ticket.subject,
      priority: ticket.priority,
      status: 'backlog',
    });

    ticket.linkedTaskId = task._id as Types.ObjectId;
    ticket.status = 'in_progress';
    await ticket.save();

    await AuditLog.create({
      tenantId,
      actorId,
      action: 'ticket.converted_to_task',
      target: ticket.subject,
    });

    res.status(201).json({
      ticket: serializeTicket(ticket),
      task: serializeTask(task),
    });
  } catch (err) {
    next(err);
  }
}
