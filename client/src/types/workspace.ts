import type { MembershipRole, Organization } from './auth';

export type TaskStatus = 'backlog' | 'in_progress' | 'in_review' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TicketStatus = 'open' | 'in_progress' | 'resolved';
export type MonitorStatus = 'pending' | 'up' | 'down';

export interface Project {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  createdAt: string;
  updatedAt: string;
}

export interface Ticket {
  id: string;
  customerName: string;
  customerEmail: string;
  subject: string;
  description: string;
  priority: TaskPriority;
  status: TicketStatus;
  slaDueAt: string;
  linkedTaskId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicOrgInfo {
  name: string;
  slug: string;
}

export interface PublicTicketResponse {
  ticketId: string;
  slaDueAt: string;
}

export interface AuditLogEntry {
  id: string;
  actor: {
    id: string;
    name: string;
    email: string;
  };
  action: string;
  target: string;
  timestamp: string;
}

export interface Monitor {
  id: string;
  name: string;
  url: string;
  status: MonitorStatus;
  lastCheckedAt?: string;
  lastResponseMs?: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GeneratedTaskDraft {
  title: string;
  priority: TaskPriority;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: MembershipRole;
  joinedAt: string;
}

export interface PendingInvite {
  id: string;
  email: string;
  role: Exclude<MembershipRole, 'owner'>;
  invitePath: string;
  expiresAt: string;
}

export interface InviteDetails {
  organization: {
    id: string;
    name: string;
    slug: string;
  };
  email: string;
  role: Exclude<MembershipRole, 'owner'>;
  expiresAt: string;
}

export interface BillingStatus {
  plan: 'free' | 'pro';
  limits: {
    projects: number | null;
    monitors: number | null;
  };
  usage: {
    projects: number;
    monitors: number;
    members: number;
  };
}

export interface CheckoutSession {
  sessionId: string;
  checkoutUrl: string;
}

export type PaymentStatus = 'created' | 'paid' | 'failed';

export interface PaymentRecord {
  id: string;
  sessionId: string;
  dodoPaymentId?: string;
  amount?: number;
  currency: string;
  plan: 'pro';
  status: PaymentStatus;
  paidAt?: string;
  createdAt?: string;
}

export interface VerifyCheckoutResponse {
  status: 'paid' | 'pending' | 'failed';
  organization?: Organization;
  payment?: PaymentRecord;
}
