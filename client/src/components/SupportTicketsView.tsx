import { useEffect, useState } from 'react';
import axios from 'axios';
import { convertTicketToTask, fetchTickets, updateTicketStatus } from '../api/workspace';
import type { Project, TaskPriority, Ticket, TicketStatus } from '../types/workspace';

interface SupportTicketsViewProps {
  orgSlug: string;
  projects: Project[];
}

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  low: 'border-slate-700 bg-slate-800 text-slate-300',
  medium: 'border-sky-800/70 bg-sky-950/60 text-sky-300',
  high: 'border-amber-800/70 bg-amber-950/60 text-amber-300',
  urgent: 'border-red-800/70 bg-red-950/60 text-red-300',
};

function getSlaBadge(slaDueAt: string, status: TicketStatus, nowMs: number): { label: string; className: string } {
  if (status === 'resolved') {
    return {
      label: 'Resolved',
      className: 'border-emerald-800/70 bg-emerald-950/50 text-emerald-300',
    };
  }

  const diffMs = new Date(slaDueAt).getTime() - nowMs;
  if (diffMs <= 0) {
    return {
      label: 'BREACHED',
      className: 'border-red-700/80 bg-red-950/80 font-semibold text-red-300',
    };
  }

  const totalMinutes = Math.ceil(diffMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const label = hours > 0 ? `${hours}h ${minutes}m left` : `${minutes}m left`;

  const isWarning = diffMs <= 2 * 60 * 60 * 1000;
  return {
    label,
    className: isWarning
      ? 'border-amber-700/80 bg-amber-950/60 text-amber-300'
      : 'border-emerald-800/70 bg-emerald-950/50 text-emerald-300',
  };
}

export function SupportTicketsView({ orgSlug, projects }: SupportTicketsViewProps) {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [convertingTicket, setConvertingTicket] = useState<Ticket | null>(null);
  const [targetProjectId, setTargetProjectId] = useState('');
  const [submittingConvert, setSubmittingConvert] = useState(false);

  const portalUrl = `${window.location.origin}/support/${orgSlug}`;

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetchTickets(statusFilter === 'all' ? undefined : statusFilter)
      .then((data) => {
        if (active) setTickets(data);
      })
      .catch((err) => {
        if (active) {
          setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to load tickets' : 'Failed to load tickets');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [statusFilter]);

  async function handleCopyPortalLink() {
    try {
      await navigator.clipboard.writeText(portalUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Unable to copy link to clipboard');
    }
  }

  async function handleStatusChange(ticketId: string, nextStatus: TicketStatus) {
    setError('');
    try {
      const updated = await updateTicketStatus(ticketId, nextStatus);
      setTickets((prev) =>
        statusFilter !== 'all' && updated.status !== statusFilter
          ? prev.filter((t) => t.id !== ticketId)
          : prev.map((t) => (t.id === ticketId ? updated : t))
      );
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to update status' : 'Failed to update status');
    }
  }

  function openConvertModal(ticket: Ticket) {
    setConvertingTicket(ticket);
    setTargetProjectId(projects[0]?.id ?? '');
  }

  async function handleConvertConfirm() {
    if (!convertingTicket || !targetProjectId) return;
    setSubmittingConvert(true);
    setError('');
    try {
      const { ticket: updated } = await convertTicketToTask(convertingTicket.id, targetProjectId);
      setTickets((prev) =>
        statusFilter !== 'all' && updated.status !== statusFilter
          ? prev.filter((t) => t.id !== updated.id)
          : prev.map((t) => (t.id === updated.id ? updated : t))
      );
      setConvertingTicket(null);
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to convert ticket' : 'Failed to convert ticket');
    } finally {
      setSubmittingConvert(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 border-b border-slate-800 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Support Tickets</h2>
          <p className="mt-1 text-sm text-slate-400">Customer helpdesk queue ordered by SLA deadline</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2">
          <span className="text-xs text-slate-400">Public Portal:</span>
          <code className="max-w-xs truncate font-mono text-xs text-indigo-300">{portalUrl}</code>
          <button
            type="button"
            onClick={() => void handleCopyPortalLink()}
            className="rounded bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-500"
          >
            {copied ? 'Copied!' : 'Copy Link'}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {(['all', 'open', 'in_progress', 'resolved'] as const).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setStatusFilter(status)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              statusFilter === status
                ? 'bg-indigo-600 text-white'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            {status === 'all' ? 'All' : status === 'in_progress' ? 'In Progress' : status[0].toUpperCase() + status.slice(1)}
          </button>
        ))}
      </div>

      {error && <p className="rounded-lg border border-red-900/60 bg-red-950/50 px-3 py-2 text-sm text-red-300">{error}</p>}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-400">Loading support tickets...</div>
      ) : tickets.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900 py-12 text-center text-sm text-slate-400">
          No support tickets found.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Ticket</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Priority</th>
                <th className="px-4 py-3 font-medium">SLA</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Kanban Task</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {tickets.map((ticket) => {
                const sla = getSlaBadge(ticket.slaDueAt, ticket.status, nowMs);
                return (
                  <tr key={ticket.id} className="align-top hover:bg-slate-800/30">
                    <td className="max-w-sm px-4 py-3">
                      <div className="font-medium text-slate-100">{ticket.subject}</div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-400">{ticket.description}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-200">{ticket.customerName}</div>
                      <div className="text-xs text-slate-400">{ticket.customerEmail}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded border px-2 py-0.5 text-xs font-medium capitalize ${PRIORITY_STYLES[ticket.priority]}`}
                      >
                        {ticket.priority}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded border px-2 py-0.5 text-xs ${sla.className}`}>
                        {sla.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={ticket.status}
                        onChange={(e) => void handleStatusChange(ticket.id, e.target.value as TicketStatus)}
                        className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200 outline-none focus:border-indigo-500"
                      >
                        <option value="open">Open</option>
                        <option value="in_progress">In Progress</option>
                        <option value="resolved">Resolved</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      {ticket.linkedTaskId ? (
                        <span className="inline-block rounded border border-indigo-700/70 bg-indigo-950/60 px-2.5 py-1 text-xs font-medium text-indigo-300">
                          Linked to Task
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={projects.length === 0}
                          onClick={() => openConvertModal(ticket)}
                          title={projects.length === 0 ? 'Create a project first' : undefined}
                          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-indigo-500 hover:text-indigo-300 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Convert to Task
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {convertingTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
          <div className="w-full max-w-md rounded-xl border border-slate-800 bg-slate-900 p-5 shadow-2xl">
            <h3 className="text-base font-semibold text-slate-100">Convert Ticket to Task</h3>
            <p className="mt-1 truncate text-xs text-slate-400">{convertingTicket.subject}</p>

            <div className="mt-4">
              <label className="mb-1 block text-xs font-medium text-slate-300">Destination Project</label>
              <select
                value={targetProjectId}
                onChange={(e) => setTargetProjectId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
              >
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConvertingTicket(null)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingConvert || !targetProjectId}
                onClick={() => void handleConvertConfirm()}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {submittingConvert ? 'Converting...' : 'Create Task'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
