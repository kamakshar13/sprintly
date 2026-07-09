'use client';

import { useState, useEffect, useRef } from 'react';
import { Task } from '@/lib/types';
import { useToast } from './Toast';
import { formatDate } from '@/lib/dates';

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
}

type ModalMode = 'create' | 'edit' | 'view';

interface TaskModalProps {
  mode: ModalMode;
  task?: Task | null;
  initialStatus?: Task['status'];
  onClose: () => void;
  onSaved: () => void;
  userRole: string;
}

const STATUSES: Task['status'][] = ['Backlog', 'In Progress', 'Review', 'Done'];
const PRIORITIES: Array<{ value: Task['priority']; label: string }> = [
  { value: 'low', label: 'Low' },
  { value: 'med', label: 'Medium' },
  { value: 'high', label: 'High' },
];

interface Comment {
  id: string;
  user_id: string;
  text: string;
  created_at: string;
  users: { name: string; avatar: string } | null;
}

export default function TaskModal({ mode, task, initialStatus, onClose, onSaved, userRole }: TaskModalProps) {
  const { addToast } = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);

  const canEdit = userRole === 'admin' || userRole === 'manager';

  const [form, setForm] = useState({
    title: task?.title || '',
    description: task?.description || '',
    status: (task?.status || initialStatus || 'Backlog') as Task['status'],
    assignee: task?.assignee || 'Unassigned',
    priority: (task?.priority || 'low') as Task['priority'],
    labels: task?.labels?.join(', ') || '',
    due_date: task?.due_date || '',
    estimate_hours: String(task?.estimate_hours ?? 0),
  });

  useEffect(() => {
    fetch('/api/users')
      .then(r => r.json())
      .then(d => setUsers(d.data || []))
      .catch(() => {});

    if (task && (mode === 'view' || mode === 'edit')) {
      fetch(`/api/comments?task_id=${task.id}`)
        .then(r => r.json())
        .then(d => setComments(d.data || []))
        .catch(() => {});
    }
  }, [task, mode]);

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setLoading(true);
    try {
      const payload: Record<string, unknown> = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        assignee: form.assignee || 'Unassigned',
        priority: form.priority,
        labels: form.labels.split(',').map(l => l.trim()).filter(Boolean),
        due_date: form.due_date || null,
        estimate_hours: parseInt(form.estimate_hours, 10) || 0,
      };

      let res: Response;
      if (mode === 'create') {
        payload.status = form.status;
        res = await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        // Edit: no status field (strict schema)
        res = await fetch(`/api/tasks/${task!.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      const json = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          addToast(json.error || 'WIP limit exceeded', 'warning');
        } else {
          throw new Error(json.error || 'Failed to save task');
        }
        return;
      }
      addToast(mode === 'create' ? 'Task created' : 'Task updated', 'success');
      onSaved();
      onClose();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to save task', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!task || !canEdit) return;
    if (!confirm(`Delete "${task.title}"? This cannot be undone.`)) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      addToast('Task deleted', 'success');
      onSaved();
      onClose();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to delete task', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || !task) return;
    setSubmittingComment(true);
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task_id: task.id, text: commentText.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setComments(prev => [...prev, json.data]);
      setCommentText('');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to add comment', 'error');
    } finally {
      setSubmittingComment(false);
    }
  };

  const assigneeOptions = ['Unassigned', ...users.map(u => u.name)];
  // Also include task's current assignee if not in list
  if (task?.assignee && !assigneeOptions.includes(task.assignee)) {
    assigneeOptions.push(task.assignee);
  }

  const priorityColors: Record<string, string> = {
    high: 'text-red-600 dark:text-red-400',
    med: 'text-yellow-600 dark:text-yellow-400',
    low: 'text-gray-500 dark:text-gray-400',
  };

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={(e) => { if (e.target === overlayRef.current) onClose(); }}
    >
      <div className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700">
          <h2 className="font-semibold text-gray-900 dark:text-white">
            {mode === 'create' ? 'New Task' : mode === 'edit' ? 'Edit Task' : 'Task Detail'}
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {mode === 'view' && task ? (
            /* View mode */
            <div className="space-y-4">
              <div>
                <h3 className="font-semibold text-lg text-gray-900 dark:text-white">{task.title}</h3>
                {task.has_warning && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">⚠ This task has a data warning</p>
                )}
              </div>

              {task.description && (
                <p className="text-sm text-gray-600 dark:text-gray-300 whitespace-pre-wrap">{task.description}</p>
              )}

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-gray-400 text-xs uppercase tracking-wide">Status</span>
                  <p className="font-medium text-gray-900 dark:text-white mt-0.5">{task.status}</p>
                  <p className="text-xs text-gray-400 mt-0.5">Drag the card to move</p>
                </div>
                <div>
                  <span className="text-gray-400 text-xs uppercase tracking-wide">Assignee</span>
                  <p className="font-medium text-gray-900 dark:text-white mt-0.5">{task.assignee || 'Unassigned'}</p>
                </div>
                <div>
                  <span className="text-gray-400 text-xs uppercase tracking-wide">Priority</span>
                  <p className={`font-medium mt-0.5 capitalize ${priorityColors[task.priority]}`}>
                    {task.priority === 'med' ? 'Medium' : task.priority}
                  </p>
                </div>
                <div>
                  <span className="text-gray-400 text-xs uppercase tracking-wide">Estimate</span>
                  <p className="font-medium text-gray-900 dark:text-white mt-0.5">{task.estimate_hours}h</p>
                </div>
                {task.due_date && (
                  <div>
                    <span className="text-gray-400 text-xs uppercase tracking-wide">Due Date</span>
                    <p className="font-medium text-gray-900 dark:text-white mt-0.5">{formatDate(task.due_date)}</p>
                  </div>
                )}
                {task.completed_date && (
                  <div>
                    <span className="text-gray-400 text-xs uppercase tracking-wide">Completed</span>
                    <p className="font-medium text-gray-900 dark:text-white mt-0.5">{formatDate(task.completed_date)}</p>
                  </div>
                )}
              </div>

              {task.labels && task.labels.length > 0 && (
                <div>
                  <span className="text-gray-400 text-xs uppercase tracking-wide">Labels</span>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {task.labels.map(l => (
                      <span key={l} className="px-2 py-0.5 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-300 text-xs rounded font-medium">
                        {l}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Comments */}
              <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
                <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
                  Comments {comments.length > 0 && `(${comments.length})`}
                </h4>
                {comments.length === 0 ? (
                  <p className="text-sm text-gray-400">No comments yet.</p>
                ) : (
                  <ul className="space-y-3 mb-4">
                    {comments.map(c => (
                      <li key={c.id} className="flex gap-2">
                        <div className="w-7 h-7 rounded-full bg-blue-500 text-white text-xs flex items-center justify-center font-bold shrink-0">
                          {(c.users?.name || 'U').charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-baseline gap-2">
                            <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{c.users?.name || 'Unknown'}</span>
                            <span className="text-xs text-gray-400">{new Date(c.created_at).toLocaleString()}</span>
                          </div>
                          <p className="text-sm text-gray-600 dark:text-gray-300 mt-0.5">{c.text}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <form onSubmit={handleAddComment} className="flex gap-2">
                  <input
                    type="text"
                    value={commentText}
                    onChange={e => setCommentText(e.target.value)}
                    placeholder="Add a comment…"
                    className="flex-1 px-3 py-2 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={!commentText.trim() || submittingComment}
                    className="px-3 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
                  >
                    Send
                  </button>
                </form>
              </div>
            </div>
          ) : (
            /* Create / Edit form */
            <form id="task-form" onSubmit={handleSubmit} className="space-y-4">
              {/* Title */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={e => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Task title"
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Description</label>
                <textarea
                  value={form.description}
                  onChange={e => setForm({ ...form, description: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                  placeholder="Optional description"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Status (create only) */}
                {mode === 'create' ? (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Status</label>
                    <select
                      value={form.status}
                      onChange={e => setForm({ ...form, status: e.target.value as Task['status'] })}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Status</label>
                    <div className="px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg text-sm bg-gray-50 dark:bg-gray-700 text-gray-500 dark:text-gray-400">
                      {task?.status} <span className="text-xs opacity-60">(drag to move)</span>
                    </div>
                  </div>
                )}

                {/* Priority */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Priority</label>
                  <select
                    value={form.priority}
                    onChange={e => setForm({ ...form, priority: e.target.value as Task['priority'] })}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Assignee */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Assignee</label>
                  <select
                    value={form.assignee}
                    onChange={e => setForm({ ...form, assignee: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {assigneeOptions.map(a => <option key={a} value={a}>{a}</option>)}
                  </select>
                </div>

                {/* Estimate */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Estimate (hours)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.estimate_hours}
                    onChange={e => setForm({ ...form, estimate_hours: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Due date */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Due Date</label>
                <input
                  type="date"
                  value={form.due_date}
                  onChange={e => setForm({ ...form, due_date: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Labels */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Labels <span className="text-gray-400 font-normal text-xs">(comma-separated)</span>
                </label>
                <input
                  type="text"
                  value={form.labels}
                  onChange={e => setForm({ ...form, labels: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g. frontend, bug, urgent"
                />
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between gap-3">
          {mode !== 'view' && canEdit && task ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors disabled:opacity-50"
            >
              {deleting ? 'Deleting…' : 'Delete'}
            </button>
          ) : (
            <div />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
            >
              {mode === 'view' ? 'Close' : 'Cancel'}
            </button>
            {mode !== 'view' && canEdit && (
              <button
                type="submit"
                form="task-form"
                disabled={loading}
                className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors font-medium"
              >
                {loading ? 'Saving…' : mode === 'create' ? 'Create Task' : 'Save Changes'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
