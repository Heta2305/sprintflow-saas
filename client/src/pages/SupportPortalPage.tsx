import { useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { fetchPublicOrgInfo, submitPublicTicket } from '../api/workspace';
import type { PublicOrgInfo, PublicTicketResponse, TaskPriority } from '../types/workspace';

export function SupportPortalPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const [org, setOrg] = useState<PublicOrgInfo | null>(null);
  const [loadingOrg, setLoadingOrg] = useState(true);
  const [orgError, setOrgError] = useState('');

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmation, setConfirmation] = useState<PublicTicketResponse | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingOrg(true);
    setOrgError('');
    fetchPublicOrgInfo(slug)
      .then((info) => {
        if (active) setOrg(info);
      })
      .catch((err) => {
        if (active) {
          setOrgError(
            axios.isAxiosError(err) ? err.response?.data?.message || 'Support portal not found' : 'Support portal not found'
          );
        }
      })
      .finally(() => {
        if (active) setLoadingOrg(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError('');
    setSubmitting(true);
    try {
      const result = await submitPublicTicket(slug, {
        customerName,
        customerEmail,
        subject,
        description,
        priority,
      });
      setConfirmation(result);
    } catch (err) {
      setSubmitError(
        axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to submit ticket' : 'Failed to submit ticket'
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    setCustomerName('');
    setCustomerEmail('');
    setSubject('');
    setDescription('');
    setPriority('medium');
    setSubmitError('');
    setConfirmation(null);
  }

  if (loadingOrg) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-sm text-slate-400">
        Loading support portal...
      </div>
    );
  }

  if (orgError || !org) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
        <div className="w-full max-w-md rounded-xl border border-slate-800 bg-slate-900 p-6 text-center">
          <h1 className="text-lg font-semibold text-slate-100">Portal Unavailable</h1>
          <p className="mt-2 text-sm text-slate-400">{orgError || 'Organization not found.'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-slate-100">
      <div className="w-full max-w-lg rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
        <div className="border-b border-slate-800 pb-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">Customer Support Portal</p>
          <h1 className="mt-1 text-xl font-semibold text-slate-100">{org.name}</h1>
          <p className="mt-1 text-sm text-slate-400">Submit a support request and our team will respond within SLA.</p>
        </div>

        {confirmation ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-lg border border-emerald-800/60 bg-emerald-950/40 p-4">
              <p className="text-sm font-medium text-emerald-300">Ticket submitted successfully</p>
              <p className="mt-2 text-xs text-slate-300">Your Ticket ID:</p>
              <p className="mt-1 rounded border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100">
                {confirmation.ticketId}
              </p>
              <p className="mt-2 text-xs text-slate-400">
                Target SLA response by {new Date(confirmation.slaDueAt).toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="w-full rounded-lg border border-slate-700 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
            >
              Submit another ticket
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {submitError && (
              <p className="rounded-lg border border-red-900/60 bg-red-950/60 px-3 py-2 text-sm text-red-300">
                {submitError}
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Your Name</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Email Address</label>
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="alex@company.com"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-300">Subject</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of the issue"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                >
                  <option value="low">Low (48h SLA)</option>
                  <option value="medium">Medium (24h SLA)</option>
                  <option value="high">High (12h SLA)</option>
                  <option value="urgent">Urgent (4h SLA)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Description</label>
              <textarea
                required
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe steps to reproduce or any error details..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
