import type { NextFunction, Request, Response } from 'express';
import { Organization } from '../models/Organization.js';
import { Ticket, computeSlaDueAt } from '../models/Ticket.js';
import { publicTicketSchema } from '../validators/ticketSchemas.js';

export async function getPublicOrgInfo(req: Request, res: Response, next: NextFunction): Promise<void> {
  const slug = req.params.slug?.trim().toLowerCase();
  if (!slug) {
    res.status(404).json({ message: 'Organization not found' });
    return;
  }

  try {
    const org = await Organization.findOne({ slug }).select('name slug').lean();
    if (!org) {
      res.status(404).json({ message: 'Organization not found' });
      return;
    }

    res.json({ organization: { name: org.name, slug: org.slug } });
  } catch (err) {
    next(err);
  }
}

export async function createPublicTicket(req: Request, res: Response, next: NextFunction): Promise<void> {
  const slug = req.params.slug?.trim().toLowerCase();
  if (!slug) {
    res.status(404).json({ message: 'Organization not found' });
    return;
  }

  const parsed = publicTicketSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  try {
    const org = await Organization.findOne({ slug }).select('_id').lean();
    if (!org) {
      res.status(404).json({ message: 'Organization not found' });
      return;
    }

    const ticket = await Ticket.create({
      tenantId: org._id,
      customerName: parsed.data.customerName,
      customerEmail: parsed.data.customerEmail,
      subject: parsed.data.subject,
      description: parsed.data.description,
      priority: parsed.data.priority,
      slaDueAt: computeSlaDueAt(parsed.data.priority),
    });

    res.status(201).json({
      ticketId: ticket._id.toString(),
      slaDueAt: ticket.slaDueAt,
    });
  } catch (err) {
    next(err);
  }
}
