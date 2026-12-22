import { useEffect, useState, type FormEvent } from 'react';
import axios from 'axios';
import { createOrg, fetchUserOrgs, switchOrg } from '../api/workspace';
import { useAuth } from '../context/AuthContext';
import type { UserOrganization } from '../types/auth';

interface WorkspaceSwitcherProps {
  onSwitched: () => void;
}

export function WorkspaceSwitcher({ onSwitched }: WorkspaceSwitcherProps) {
  const { session, setSession } = useAuth();
  const [orgs, setOrgs] = useState<UserOrganization[]>([]);
  const [open, setOpen] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newOrgName, setNewOrgName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session) return;
    let active = true;
    fetchUserOrgs()
      .then((res) => {
        if (active) setOrgs(res.organizations);
      })
      .catch(() => {
        /* fallback to current session org */
      });
    return () => {
      active = false;
    };
  }, [session?.organization.id, session?.organization.plan]);

  if (!session) return null;

  async function handleSwitch(tenantId: string) {
    if (tenantId === session?.organization.id) {
      setOpen(false);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const nextSession = await switchOrg(tenantId);
      setSession(nextSession);
      setOpen(false);
      onSwitched();
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to switch workspace' : 'Failed to switch workspace');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    setBusy(true);
    setError('');
    try {
      const nextSession = await createOrg(newOrgName.trim());
      setSession(nextSession);
      setNewOrgName('');
      setShowCreateModal(false);
      setOpen(false);
      onSwitched();
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to create workspace' : 'Failed to create workspace');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="relative border-b border-slate-800 p-4">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          disabled={busy}
          className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-left transition-colors hover:border-slate-700"
        >
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-slate-100">{session.organization.name}</h1>
            <p className="mt-0.5 truncate text-[11px] text-slate-400">
              /{session.organization.slug} · {session.organization.plan.toUpperCase()} · {session.role}
            </p>
          </div>
          <span className="shrink-0 text-xs text-slate-400">{open ? '▲' : '▼'}</span>
        </button>

        {open && (
          <div className="absolute right-3 left-3 z-20 mt-2 rounded-xl border border-slate-700 bg-slate-900 p-2 shadow-xl">
            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Workspaces
            </p>
            <div className="max-h-52 space-y-1 overflow-y-auto">
              {(orgs.length > 0 ? orgs : [{ ...session.organization, role: session.role }]).map((org) => {
                const isCurrent = org.id === session.organization.id;
                return (
                  <button
                    key={org.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSwitch(org.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                      isCurrent ? 'bg-indigo-600/20 text-indigo-300' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span className="truncate font-medium">{org.name}</span>
                    <span className="ml-2 shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                      {org.role}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-2 border-t border-slate-800 pt-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setShowCreateModal(true);
                }}
                className="w-full rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
              >
                + Create Workspace
              </button>
            </div>
            {error && <p className="mt-2 px-2 text-xs text-red-400">{error}</p>}
          </div>
        )}
      </div>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 px-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-sm space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-100">Create Workspace</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-xs text-slate-400 hover:text-slate-200"
              >
                Close
              </button>
            </div>
            {error && <p className="rounded bg-red-950/60 px-3 py-2 text-xs text-red-300">{error}</p>}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Workspace Name</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                placeholder="Acme Engineering"
                value={newOrgName}
                onChange={(e) => setNewOrgName(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {busy ? 'Creating...' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
