import { api } from './client';
import type { MembershipRole, Organization, UserOrganization, WorkspaceSession } from '../types/auth';
import type {
  AuditLogEntry,
  BillingStatus,
  CheckoutSession,
  GeneratedTaskDraft,
  InviteDetails,
  Monitor,
  PaymentRecord,
  PendingInvite,
  Project,
  PublicOrgInfo,
  PublicTicketResponse,
  Task,
  TaskPriority,
  TaskStatus,
  TeamMember,
  Ticket,
  TicketStatus,
  VerifyCheckoutResponse,
} from '../types/workspace';

export async function fetchProjects(): Promise<Project[]> {
  const res = await api.get<{ projects: Project[] }>('/projects');
  return res.data.projects;
}

export async function createProject(payload: { name: string; description: string }): Promise<Project> {
  const res = await api.post<{ project: Project }>('/projects', payload);
  return res.data.project;
}

export async function deleteProject(projectId: string): Promise<void> {
  await api.delete(`/projects/${projectId}`);
}

export async function fetchTasks(
  projectId: string,
  filters?: { priority?: TaskPriority; status?: TaskStatus }
): Promise<Task[]> {
  const res = await api.get<{ tasks: Task[] }>(`/projects/${projectId}/tasks`, { params: filters });
  return res.data.tasks;
}

export async function createTask(
  projectId: string,
  payload: { title: string; status?: TaskStatus; priority?: TaskPriority }
): Promise<Task> {
  const res = await api.post<{ task: Task }>(`/projects/${projectId}/tasks`, payload);
  return res.data.task;
}

export async function updateTask(
  projectId: string,
  taskId: string,
  payload: Partial<Pick<Task, 'title' | 'status' | 'priority'>>
): Promise<Task> {
  const res = await api.patch<{ task: Task }>(`/projects/${projectId}/tasks/${taskId}`, payload);
  return res.data.task;
}

export async function deleteTask(projectId: string, taskId: string): Promise<void> {
  await api.delete(`/projects/${projectId}/tasks/${taskId}`);
}

export async function fetchAuditLogs(): Promise<AuditLogEntry[]> {
  const res = await api.get<{ logs: AuditLogEntry[] }>('/audit-logs');
  return res.data.logs;
}

export async function fetchPublicOrgInfo(slug: string): Promise<PublicOrgInfo> {
  const res = await api.get<{ organization: PublicOrgInfo }>(`/public/${encodeURIComponent(slug)}/info`);
  return res.data.organization;
}

export async function submitPublicTicket(
  slug: string,
  payload: {
    customerName: string;
    customerEmail: string;
    subject: string;
    description: string;
    priority: TaskPriority;
  }
): Promise<PublicTicketResponse> {
  const res = await api.post<PublicTicketResponse>(`/public/${encodeURIComponent(slug)}/tickets`, payload);
  return res.data;
}

export async function fetchTickets(status?: TicketStatus): Promise<Ticket[]> {
  const res = await api.get<{ tickets: Ticket[] }>('/tickets', {
    params: status ? { status } : undefined,
  });
  return res.data.tickets;
}

export async function updateTicketStatus(ticketId: string, status: TicketStatus): Promise<Ticket> {
  const res = await api.patch<{ ticket: Ticket }>(`/tickets/${ticketId}/status`, { status });
  return res.data.ticket;
}

export async function convertTicketToTask(
  ticketId: string,
  projectId: string
): Promise<{ ticket: Ticket; task: Task }> {
  const res = await api.post<{ ticket: Ticket; task: Task }>(`/tickets/${ticketId}/convert-to-task`, { projectId });
  return res.data;
}

export async function fetchMonitors(): Promise<Monitor[]> {
  const res = await api.get<{ monitors: Monitor[] }>('/monitors');
  return res.data.monitors;
}

export async function createMonitor(payload: { name: string; url: string }): Promise<Monitor> {
  const res = await api.post<{ monitor: Monitor }>('/monitors', payload);
  return res.data.monitor;
}

export async function checkMonitor(monitorId: string): Promise<Monitor> {
  const res = await api.post<{ monitor: Monitor }>(`/monitors/${monitorId}/check`);
  return res.data.monitor;
}

export async function deleteMonitor(monitorId: string): Promise<void> {
  await api.delete(`/monitors/${monitorId}`);
}

export async function generateAiTasks(
  prompt: string
): Promise<{ tasks: GeneratedTaskDraft[]; source: 'gemini' | 'fallback' }> {
  const res = await api.post<{ tasks: GeneratedTaskDraft[]; source: 'gemini' | 'fallback' }>('/ai/generate-tasks', {
    prompt,
  });
  return res.data;
}

export async function fetchUserOrgs(): Promise<{ organizations: UserOrganization[]; activeTenantId: string }> {
  const res = await api.get<{ organizations: UserOrganization[]; activeTenantId: string }>('/orgs');
  return res.data;
}

export async function createOrg(name: string): Promise<WorkspaceSession> {
  const res = await api.post<WorkspaceSession>('/orgs', { name });
  return res.data;
}

export async function switchOrg(tenantId: string): Promise<WorkspaceSession> {
  const res = await api.post<WorkspaceSession>('/orgs/switch', { tenantId });
  return res.data;
}

export async function fetchTeamMembers(): Promise<{ members: TeamMember[]; invites: PendingInvite[] }> {
  const res = await api.get<{ members: TeamMember[]; invites: PendingInvite[] }>('/team/members');
  return res.data;
}

export async function verifyEmail(payload: { email: string; otp: string }): Promise<WorkspaceSession> {
  const res = await api.post<WorkspaceSession>('/auth/verify-email', payload);
  return res.data;
}

export async function resendOtp(email: string): Promise<{ message: string }> {
  const res = await api.post<{ message: string }>('/auth/resend-otp', { email });
  return res.data;
}

export async function forgotPassword(email: string): Promise<{ message: string }> {
  const res = await api.post<{ message: string }>('/auth/forgot-password', { email });
  return res.data;
}

export async function resetPassword(payload: { token: string; password: string }): Promise<{ message: string }> {
  const res = await api.post<{ message: string }>('/auth/reset-password', payload);
  return res.data;
}

export async function createTeamInvite(payload: {
  email: string;
  role: Exclude<MembershipRole, 'owner'>;
}): Promise<{ invite: PendingInvite; invitePath: string; emailSent: boolean }> {
  const res = await api.post<{ invite: PendingInvite; invitePath: string; emailSent: boolean }>('/team/invites', payload);
  return res.data;
}

export async function revokeTeamInvite(inviteId: string): Promise<void> {
  await api.delete(`/team/invites/${encodeURIComponent(inviteId)}`);
}

export async function updateTeamMemberRole(userId: string, role: MembershipRole): Promise<TeamMember> {
  const res = await api.patch<{ member: TeamMember }>(`/team/members/${userId}/role`, { role });
  return res.data.member;
}

export async function removeTeamMember(userId: string): Promise<void> {
  await api.delete(`/team/members/${userId}`);
}

export async function fetchInviteDetails(token: string): Promise<InviteDetails> {
  const res = await api.get<InviteDetails>(`/invites/${encodeURIComponent(token)}`);
  return res.data;
}

export async function acceptInvite(
  token: string,
  payload?: { name?: string; password?: string }
): Promise<WorkspaceSession> {
  const res = await api.post<WorkspaceSession>(`/invites/${encodeURIComponent(token)}/accept`, payload ?? {});
  return res.data;
}

export async function fetchBillingStatus(): Promise<BillingStatus> {
  const res = await api.get<BillingStatus>('/billing/status');
  return res.data;
}

export async function createBillingCheckout(): Promise<CheckoutSession> {
  const res = await api.post<CheckoutSession>('/billing/checkout');
  return res.data;
}

export async function verifyBillingCheckout(sessionId: string): Promise<VerifyCheckoutResponse> {
  const res = await api.post<VerifyCheckoutResponse>('/billing/verify', { sessionId });
  return res.data;
}

export async function fetchBillingPayments(): Promise<PaymentRecord[]> {
  const res = await api.get<{ payments: PaymentRecord[] }>('/billing/payments');
  return res.data.payments;
}

export async function downgradeBillingPlan(): Promise<Organization> {
  const res = await api.post<{ organization: Organization }>('/billing/downgrade');
  return res.data.organization;
}
