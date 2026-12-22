import { useEffect, useState, type DragEvent, type FormEvent } from 'react';
import axios from 'axios';
import { createTask, deleteTask, fetchTasks, updateTask } from '../api/workspace';
import type { MembershipRole } from '../types/auth';
import type { Project, Task, TaskPriority, TaskStatus } from '../types/workspace';
import { AiTaskGeneratorModal } from './AiTaskGeneratorModal';

const COLUMNS: { key: TaskStatus; label: string }[] = [
  { key: 'backlog', label: 'Backlog' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'in_review', label: 'In Review' },
  { key: 'done', label: 'Done' },
];

const PRIORITY_BADGE: Record<TaskPriority, string> = {
  low: 'border-slate-700 bg-slate-800 text-slate-300',
  medium: 'border-sky-800/70 bg-sky-950/60 text-sky-300',
  high: 'border-amber-800/70 bg-amber-950/60 text-amber-300',
  urgent: 'border-red-800/70 bg-red-950/60 text-red-300',
};

interface KanbanBoardProps {
  project: Project;
  role: MembershipRole;
  onDeleteProject: (projectId: string) => Promise<void>;
}

export function KanbanBoard({ project, role, onDeleteProject }: KanbanBoardProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | ''>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState<TaskPriority>('medium');
  const [newStatus, setNewStatus] = useState<TaskStatus>('backlog');
  const [saving, setSaving] = useState(false);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);

  const canWriteTasks = role === 'owner' || role === 'admin' || role === 'member';
  const canDelete = role === 'owner' || role === 'admin';

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetchTasks(project.id, priorityFilter ? { priority: priorityFilter } : undefined)
      .then((data) => {
        if (active) setTasks(data);
      })
      .catch((err) => {
        if (active) {
          setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to load tasks' : 'Failed to load tasks');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [project.id, priorityFilter]);

  async function handleAddTask(e: FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSaving(true);
    setError('');
    try {
      const task = await createTask(project.id, {
        title: newTitle.trim(),
        priority: newPriority,
        status: newStatus,
      });
      if (!priorityFilter || task.priority === priorityFilter) {
        setTasks((prev) => [task, ...prev]);
      }
      setNewTitle('');
      setNewPriority('medium');
      setNewStatus('backlog');
      setShowAddForm(false);
    } catch (err) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to create task' : 'Failed to create task');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(taskId: string, nextStatus: TaskStatus) {
    const previous = tasks;
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t)));
    setError('');
    try {
      const updated = await updateTask(project.id, taskId, { status: nextStatus });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
    } catch (err) {
      setTasks(previous);
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to update task' : 'Failed to update task');
    }
  }

  async function handleDeleteTask(taskId: string) {
    const previous = tasks;
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    setError('');
    try {
      await deleteTask(project.id, taskId);
    } catch (err) {
      setTasks(previous);
      setError(axios.isAxiosError(err) ? err.response?.data?.message || 'Failed to delete task' : 'Failed to delete task');
    }
  }

  function handleDragStart(e: DragEvent<HTMLDivElement>, taskId: string) {
    setDraggedTaskId(taskId);
    e.dataTransfer.setData('text/plain', taskId);
    e.dataTransfer.effectAllowed = 'move';
  }

  function handleDrop(e: DragEvent<HTMLDivElement>, status: TaskStatus) {
    e.preventDefault();
    setDragOverColumn(null);
    if (!canWriteTasks) return;
    const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
    setDraggedTaskId(null);
    if (!taskId) return;
    const existing = tasks.find((t) => t.id === taskId);
    if (existing && existing.status !== status) {
      void handleStatusChange(taskId, status);
    }
  }

  return (
    <div className="flex h-full flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">{project.name}</h2>
          {project.description && <p className="mt-1 text-sm text-slate-400">{project.description}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | '')}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-indigo-500"
          >
            <option value="">All priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>

          {canWriteTasks && (
            <>
              <button
                type="button"
                onClick={() => setShowAddForm((prev) => !prev)}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
              >
                + Add Task
              </button>
              <button
                type="button"
                onClick={() => setShowAiModal(true)}
                className="rounded-lg border border-indigo-700/70 bg-indigo-950/50 px-3 py-1.5 text-xs font-medium text-indigo-300 hover:bg-indigo-950"
              >
                AI Generate Tasks
              </button>
            </>
          )}

          {canDelete && (
            <button
              type="button"
              onClick={() => void onDeleteProject(project.id)}
              className="rounded-lg border border-red-900/70 bg-red-950/30 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-950/70"
            >
              Delete Project
            </button>
          )}
        </div>
      </div>

      {error && <p className="rounded-lg border border-red-900/60 bg-red-950/50 px-3 py-2 text-sm text-red-300">{error}</p>}

      {showAddForm && canWriteTasks && (
        <form
          onSubmit={handleAddTask}
          className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4"
        >
          <input
            type="text"
            required
            maxLength={160}
            placeholder="Task title..."
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="min-w-56 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
          />
          <select
            value={newPriority}
            onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 outline-none focus:border-indigo-500"
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
          <select
            value={newStatus}
            onChange={(e) => setNewStatus(e.target.value as TaskStatus)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 outline-none focus:border-indigo-500"
          >
            {COLUMNS.map((col) => (
              <option key={col.key} value={col.key}>
                {col.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Create Task'}
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm(false)}
            className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800"
          >
            Cancel
          </button>
        </form>
      )}

      {loading ? (
        <div className="flex flex-1 items-center justify-center text-sm text-slate-400">Loading tasks...</div>
      ) : (
        <div className="grid flex-1 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((column) => {
            const columnTasks = tasks.filter((t) => t.status === column.key);
            const isDropTarget = dragOverColumn === column.key;

            return (
              <div
                key={column.key}
                onDragOver={(e) => {
                  if (!canWriteTasks) return;
                  e.preventDefault();
                  setDragOverColumn(column.key);
                }}
                onDragLeave={() => {
                  if (dragOverColumn === column.key) setDragOverColumn(null);
                }}
                onDrop={(e) => handleDrop(e, column.key)}
                className={`flex flex-col rounded-xl border bg-slate-900/70 p-3 transition-colors ${
                  isDropTarget ? 'border-indigo-500 bg-indigo-950/20' : 'border-slate-800'
                }`}
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">{column.label}</h3>
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-400">
                    {columnTasks.length}
                  </span>
                </div>

                <div className="flex flex-1 flex-col gap-2.5">
                  {columnTasks.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-800 py-6 text-center text-xs text-slate-500">
                      No tasks
                    </p>
                  ) : (
                    columnTasks.map((task) => (
                      <div
                        key={task.id}
                        draggable={canWriteTasks}
                        onDragStart={(e) => handleDragStart(e, task.id)}
                        onDragEnd={() => {
                          setDraggedTaskId(null);
                          setDragOverColumn(null);
                        }}
                        className={`rounded-lg border border-slate-800 bg-slate-950 p-3 ${
                          canWriteTasks ? 'cursor-grab active:cursor-grabbing' : ''
                        }`}
                      >
                        <div className="mb-2 flex items-start justify-between gap-2">
                          <span
                            className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase ${
                              PRIORITY_BADGE[task.priority]
                            }`}
                          >
                            {task.priority}
                          </span>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteTask(task.id)}
                              className="text-xs text-slate-500 hover:text-red-400"
                              title="Delete task"
                            >
                              Delete
                            </button>
                          )}
                        </div>

                        <p className="text-sm font-medium text-slate-100">{task.title}</p>

                        {canWriteTasks && (
                          <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-900 pt-2">
                            <span className="text-[11px] text-slate-500">Move</span>
                            <select
                              aria-label={`Move ${task.title}`}
                              value={task.status}
                              onChange={(e) => void handleStatusChange(task.id, e.target.value as TaskStatus)}
                              className="rounded border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 outline-none focus:border-indigo-500"
                            >
                              {COLUMNS.map((opt) => (
                                <option key={opt.key} value={opt.key}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showAiModal && canWriteTasks && (
        <AiTaskGeneratorModal
          projectId={project.id}
          onClose={() => setShowAiModal(false)}
          onTasksAdded={(created) => {
            const visible = priorityFilter ? created.filter((t) => t.priority === priorityFilter) : created;
            setTasks((prev) => [...visible, ...prev]);
          }}
        />
      )}
    </div>
  );
}
