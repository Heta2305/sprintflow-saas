import { z } from 'zod';
import { TASK_PRIORITIES } from './workspaceSchemas.js';

export const TICKET_STATUSES = ['open', 'in_progress', 'resolved'] as const;

export const publicTicketSchema = z.object({
  customerName: z.string().trim().min(1, 'Name is required').max(100),
  customerEmail: z.string().trim().email('Valid email is required').max(160),
  subject: z.string().trim().min(1, 'Subject is required').max(160),
  description: z.string().trim().min(1, 'Description is required').max(2000),
  priority: z.enum(TASK_PRIORITIES).optional().default('medium'),
});

export const ticketQuerySchema = z.object({
  status: z.enum(TICKET_STATUSES).optional(),
});

export const updateTicketStatusSchema = z.object({
  status: z.enum(TICKET_STATUSES),
});

export const convertToTaskSchema = z.object({
  projectId: z.string().trim().min(1, 'Project ID is required'),
});
