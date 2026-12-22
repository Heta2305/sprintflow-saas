import { useEffect, useState, type FormEvent } from 'react';
import axios from 'axios';
import { checkMonitor, createMonitor, deleteMonitor, fetchMonitors } from '../api/workspace';
import type { MembershipRole } from '../types/auth';
import type { Monitor, MonitorStatus } from '../types/workspace';

const STATUS_BADGE: Record<MonitorStatus, { label: string; classes: string }> = {
  up: { label: 'UP', classes: 'border-emerald-800/70 bg-emerald-950/60 text-emerald-300' },
  down: { label: 'DOWN', classes: 'border-red-800/70 bg-red-950/60 text-red-300' },
  pending: { label: 'PENDING', classes: 'border-slate-700 bg-slate-800 text-slate-300' },
};

interface UptimeMonitorsViewProps {
  role: MembershipRole;
}

export function UptimeMonitorsView({ role }: UptimeMonitorsViewProps) {
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [creating, setCreating] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);

  const canManage = role === 'owner' || role === 'admin';
  const canCheck = canManage || role === 'member';

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchMonitors()
      .then((data) => {
        if (active) setMonitors(data);
      })
      .catch((err) => {
        if (active) {
          setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to load monitors' : 'Failed to load monitors');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !url.trim()) return;
    setCreating(true);
    setError('');
    try {
      const monitor = await createMonitor({ name: name.trim(), url: url.trim() });
      setMonitors((prev) => [monitor, ...prev]);
      setName('');
      setUrl('');
      setShowForm(false);
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to create monitor' : 'Failed to create monitor');
    } finally {
      setCreating(false);
    }
  }

  async function handleCheckNow(monitorId: string) {
    setCheckingId(monitorId);
    setError('');
    try {
      const updated = await checkMonitor(monitorId);
      setMonitors((prev) => prev.map((m) => (m.id === monitorId ? updated : m)));
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to check monitor' : 'Failed to check monitor');
    } finally {
      setCheckingId(null);
    }
  }

  async function handleDelete(monitorId: string) {
    const previous = monitors;
    setMonitors((prev) => prev.filter((m) => m.id !== monitorId));
    setError('');
    try {
      await deleteMonitor(monitorId);
    } catch (err) {
      setMonitors(previous);
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to delete monitor' : 'Failed to delete monitor');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Uptime Monitors</h2>
          <p className="mt-1 text-sm text-slate-400">
            Background health checks every 5 minutes with automatic urgent tickets on downtime
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => {
              setShowForm((prev) => !prev);
              setError('');
            }}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
          >
            + Add Monitor
          </button>
        )}
      </div>

      {error && <p className="rounded-lg border border-red-900/60 bg-red-950/50 px-3 py-2 text-sm text-red-300">{error}</p>}

      {showForm && canManage && (
        <form
          onSubmit={handleCreate}
          className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4"
        >
          <input
            type="text"
            required
            maxLength={80}
            placeholder="Service name (e.g. Marketing API)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-w-48 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
          />
          <input
            type="url"
            required
            placeholder="https://example.com/health"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="min-w-64 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={creating}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {creating ? 'Adding & Pinging...' : 'Save Monitor'}
          </button>
          <button
            type="button"
            onClick={() => setShowForm(false)}
            className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800"
          >
            Cancel
          </button>
        </form>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-400">Loading monitors...</div>
      ) : monitors.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 py-12 text-center text-sm text-slate-400">
          No monitors configured yet.{canManage ? ' Click "+ Add Monitor" to start tracking an endpoint.' : ''}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {monitors.map((monitor) => {
            const badge = STATUS_BADGE[monitor.status];
            const isChecking = checkingId === monitor.id;

            return (
              <div key={monitor.id} className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-medium text-slate-100">{monitor.name}</h3>
                      <a
                        href={monitor.url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-0.5 block truncate text-xs text-indigo-400 hover:underline"
                      >
                        {monitor.url}
                      </a>
                    </div>
                    <span className={`shrink-0 rounded border px-2 py-0.5 text-[11px] font-semibold uppercase ${badge.classes}`}>
                      {badge.label}
                    </span>
                  </div>

                  {monitor.lastError && (
                    <p className="rounded border border-red-900/50 bg-red-950/30 px-2.5 py-1.5 text-xs text-red-300">
                      {monitor.lastError}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span>
                      Latency:{' '}
                      <strong className="font-medium text-slate-200">
                        {monitor.lastResponseMs !== undefined ? `${monitor.lastResponseMs}ms` : '—'}
                      </strong>
                    </span>
                    <span>
                      Last checked:{' '}
                      <strong className="font-medium text-slate-200">
                        {monitor.lastCheckedAt ? new Date(monitor.lastCheckedAt).toLocaleString() : 'Never'}
                      </strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {canCheck && (
                      <button
                        type="button"
                        disabled={isChecking}
                        onClick={() => void handleCheckNow(monitor.id)}
                        className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                      >
                        {isChecking ? 'Checking...' : 'Check Now'}
                      </button>
                    )}
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(monitor.id)}
                        className="rounded-lg border border-red-900/70 bg-red-950/30 px-2.5 py-1 text-xs font-medium text-red-300 hover:bg-red-950/70"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
