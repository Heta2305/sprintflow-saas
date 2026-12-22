import { useEffect, useState } from 'react';
import axios from 'axios';
import { deleteProject, fetchProjects } from '../api/workspace';
import { AuditLogsView } from '../components/AuditLogsView';
import { BillingView } from '../components/BillingView';
import { KanbanBoard } from '../components/KanbanBoard';
import { NewProjectModal } from '../components/NewProjectModal';
import { SupportTicketsView } from '../components/SupportTicketsView';
import { TeamView } from '../components/TeamView';
import { UptimeMonitorsView } from '../components/UptimeMonitorsView';
import { WorkspaceSwitcher } from '../components/WorkspaceSwitcher';
import { useAuth } from '../context/AuthContext';
import type { Project } from '../types/workspace';

type ActiveView = 'board' | 'tickets' | 'monitors' | 'audit' | 'team' | 'billing';

export function WorkspacePage() {
  const { session, logout } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ActiveView>(() => {
    const params = new URLSearchParams(window.location.search);
    const billingParam = params.get('billing');
    const isReturn =
      billingParam === 'return' ||
      billingParam === 'cancel' ||
      params.has('payment_id') ||
      params.has('subscription_id');
    return isReturn ? 'billing' : 'board';
  });
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [showNewModal, setShowNewModal] = useState(false);
  const [error, setError] = useState('');

  const orgId = session?.organization.id;

  useEffect(() => {
    if (!orgId) return;
    let active = true;
    setLoadingProjects(true);
    setError('');
    fetchProjects()
      .then((list) => {
        if (!active) return;
        setProjects(list);
        setSelectedProjectId((prev) => (prev && list.some((p) => p.id === prev) ? prev : list[0]?.id ?? null));
      })
      .catch((err) => {
        if (active) {
          setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to load projects' : 'Failed to load projects');
        }
      })
      .finally(() => {
        if (active) setLoadingProjects(false);
      });

    return () => {
      active = false;
    };
  }, [orgId]);

  if (!session) return null;

  const isManager = session.role === 'owner' || session.role === 'admin';
  const selectedProject = projects.find((p) => p.id === selectedProjectId) ?? null;

  function handleWorkspaceSwitched() {
    setSelectedProjectId(null);
    setActiveView('board');
  }

  function handleProjectCreated(project: Project) {
    setProjects((prev) => [project, ...prev]);
    setSelectedProjectId(project.id);
    setActiveView('board');
  }

  async function handleDeleteProject(projectId: string) {
    setError('');
    try {
      await deleteProject(projectId);
      const remaining = projects.filter((p) => p.id !== projectId);
      setProjects(remaining);
      if (selectedProjectId === projectId) {
        setSelectedProjectId(remaining[0]?.id ?? null);
      }
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to delete project' : 'Failed to delete project');
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100 md:flex-row">
      <aside className="flex w-full shrink-0 flex-col border-b border-slate-800 bg-slate-900 md:w-68 md:border-r md:border-b-0">
        <WorkspaceSwitcher onSwitched={handleWorkspaceSwitched} />

        <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-4">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Projects</span>
              {isManager && (
                <button
                  type="button"
                  onClick={() => setShowNewModal(true)}
                  className="rounded bg-indigo-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
                >
                  + New Project
                </button>
              )}
            </div>

            {loadingProjects ? (
              <p className="text-xs text-slate-500">Loading projects...</p>
            ) : projects.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-800 px-3 py-3 text-xs text-slate-500">
                No projects yet.
              </p>
            ) : (
              <nav className="space-y-1">
                {projects.map((project) => {
                  const isActive = activeView === 'board' && selectedProjectId === project.id;
                  return (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => {
                        setSelectedProjectId(project.id);
                        setActiveView('board');
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                        isActive
                          ? 'bg-indigo-600/20 font-medium text-indigo-300'
                          : 'text-slate-300 hover:bg-slate-800/70'
                      }`}
                    >
                      <span className="truncate">{project.name}</span>
                    </button>
                  );
                })}
              </nav>
            )}
          </div>

          <div className="space-y-1 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={() => setActiveView('tickets')}
              className={`w-full rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                activeView === 'tickets'
                  ? 'bg-indigo-600/20 font-medium text-indigo-300'
                  : 'text-slate-300 hover:bg-slate-800/70'
              }`}
            >
              Support Tickets
            </button>

            <button
              type="button"
              onClick={() => setActiveView('monitors')}
              className={`w-full rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                activeView === 'monitors'
                  ? 'bg-indigo-600/20 font-medium text-indigo-300'
                  : 'text-slate-300 hover:bg-slate-800/70'
              }`}
            >
              Uptime Monitors
            </button>

            {isManager && (
              <button
                type="button"
                onClick={() => setActiveView('audit')}
                className={`w-full rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                  activeView === 'audit'
                    ? 'bg-indigo-600/20 font-medium text-indigo-300'
                    : 'text-slate-300 hover:bg-slate-800/70'
                }`}
              >
                Audit Logs
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveView('team')}
              className={`w-full rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                activeView === 'team'
                  ? 'bg-indigo-600/20 font-medium text-indigo-300'
                  : 'text-slate-300 hover:bg-slate-800/70'
              }`}
            >
              Team & Roles
            </button>

            <button
              type="button"
              onClick={() => setActiveView('billing')}
              className={`w-full rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                activeView === 'billing'
                  ? 'bg-indigo-600/20 font-medium text-indigo-300'
                  : 'text-slate-300 hover:bg-slate-800/70'
              }`}
            >
              Billing & Plan
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-800 p-4">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-200">{session.user.name}</p>
            <p className="truncate text-xs text-slate-400">{session.user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="shrink-0 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            Sign out
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto p-6">
        {error && <p className="mb-4 rounded-lg border border-red-900/60 bg-red-950/50 px-3 py-2 text-sm text-red-300">{error}</p>}

        {activeView === 'tickets' ? (
          <SupportTicketsView orgSlug={session.organization.slug} projects={projects} />
        ) : activeView === 'monitors' ? (
          <UptimeMonitorsView role={session.role} />
        ) : activeView === 'audit' && isManager ? (
          <AuditLogsView />
        ) : activeView === 'team' ? (
          <TeamView />
        ) : activeView === 'billing' ? (
          <BillingView />
        ) : selectedProject ? (
          <KanbanBoard project={selectedProject} role={session.role} onDeleteProject={handleDeleteProject} />
        ) : (
          <div className="flex h-full min-h-80 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
            <h2 className="text-lg font-medium text-slate-200">No project selected</h2>
            <p className="mt-1 text-sm text-slate-400">
              {isManager
                ? 'Create your first project to start tracking tasks on the Kanban board.'
                : 'Ask a workspace owner or admin to create a project.'}
            </p>
            {isManager && (
              <button
                type="button"
                onClick={() => setShowNewModal(true)}
                className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
              >
                + New Project
              </button>
            )}
          </div>
        )}
      </main>

      {showNewModal && (
        <NewProjectModal onClose={() => setShowNewModal(false)} onCreated={handleProjectCreated} />
      )}
    </div>
  );
}
