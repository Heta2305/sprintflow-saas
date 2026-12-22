import { useEffect, useState } from 'react';
import axios from 'axios';
import { fetchAuditLogs } from '../api/workspace';
import type { AuditLogEntry } from '../types/workspace';

export function AuditLogsView() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchAuditLogs()
      .then((data) => {
        if (active) setLogs(data);
      })
      .catch((err) => {
        if (active) {
          setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to load audit logs' : 'Failed to load audit logs');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-4">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-xl font-semibold text-slate-100">Audit Logs</h2>
        <p className="mt-1 text-sm text-slate-400">Latest 50 workspace security and activity events</p>
      </div>

      {error && <p className="rounded-lg border border-red-900/60 bg-red-950/50 px-3 py-2 text-sm text-red-300">{error}</p>}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-400">Loading audit logs...</div>
      ) : logs.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900 py-12 text-center text-sm text-slate-400">
          No audit events recorded yet.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Actor</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Target</th>
                <th className="px-4 py-3 font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {logs.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-800/30">
                  <td className="px-4 py-3 text-slate-200">
                    <div className="font-medium">{entry.actor.name}</div>
                    {entry.actor.email && <div className="text-xs text-slate-400">{entry.actor.email}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-xs text-indigo-300">
                      {entry.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-300">{entry.target}</td>
                  <td className="px-4 py-3 text-xs text-slate-400">
                    {new Date(entry.timestamp).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
