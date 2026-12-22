import { Schema, model, type Document, type Types } from 'mongoose';
import type { TaskPriority } from './Task.js';

export type TicketStatus = 'open' | 'in_progress' | 'resolved';
export type TicketPriority = TaskPriority;

const SLA_HOURS_BY_PRIORITY: Record<TicketPriority, number> = {
  urgent: 4,
  high: 12,
  medium: 24,
  low: 48,
};

export function computeSlaDueAt(priority: TicketPriority, from = new Date()): Date {
  const hours = SLA_HOURS_BY_PRIORITY[priority] ?? 24;
  return new Date(from.getTime() + hours * 60 * 60 * 1000);
}

export interface ITicket extends Document {
  tenantId: Types.ObjectId;
  customerName: string;
  customerEmail: string;
  subject: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  slaDueAt: Date;
  linkedTaskId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const ticketSchema = new Schema<ITicket>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, required: true, trim: true, lowercase: true },
    subject: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
    },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'resolved'],
      default: 'open',
    },
    slaDueAt: { type: Date, required: true },
    linkedTaskId: { type: Schema.Types.ObjectId, ref: 'Task' },
  },
  { timestamps: true }
);

ticketSchema.pre('validate', function calculateSla(next) {
  if (this.isNew && !this.slaDueAt) {
    this.slaDueAt = computeSlaDueAt(this.priority);
  }
  next();
});

ticketSchema.index({ tenantId: 1, status: 1, slaDueAt: 1 });

export const Ticket = model<ITicket>('Ticket', ticketSchema);
