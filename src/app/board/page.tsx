'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  DragStartEvent,
  DragEndEvent,
  DragOverEvent,
  useDroppable,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';

import { Task } from '@/lib/types';
import { isDateInWeek } from '@/lib/dates';
import { useToast } from '@/components/Toast';
import TaskCard from '@/components/TaskCard';
import TaskModal from '@/components/TaskModal';
import Filters, { FilterState, applyFilters } from '@/components/Filters';
import TopBar from '@/components/TopBar';
import { useLive } from '@/components/useLive';

// ─── Types ──────────────────────────────────────────────────────────────────

type Status = 'Backlog' | 'In Progress' | 'Review' | 'Done';

const COLUMNS: { id: Status; label: string; wip: number | null }[] = [
  { id: 'Backlog',     label: 'Backlog',     wip: null },
  { id: 'In Progress', label: 'In Progress', wip: 5 },
  { id: 'Review',      label: 'Review',      wip: 3 },
  { id: 'Done',        label: 'Done',        wip: null },
];

interface MoveRecord {
  id: string;
  fromStatus: Status;
  fromPosition: number;
  toStatus: Status;
  toPosition: number;
}

// ─── Column droppable ───────────────────────────────────────────────────────

function ColumnDroppable({
  id,
  children,
  isDoneLocked,
}: {
  id: Status;
  children: React.ReactNode;
  isDoneLocked: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={`flex-1 min-h-[120px] rounded-lg transition-colors ${
        isOver
          ? isDoneLocked
            ? 'bg-red-50 dark:bg-red-900/20 ring-2 ring-red-300 dark:ring-red-700'
            : 'bg-blue-50 dark:bg-blue-900/20 ring-2 ring-blue-300 dark:ring-blue-700'
          : ''
      }`}
    >
      {children}
    </div>
  );
}

// ─── Main board component ───────────────────────────────────────────────────

export default function BoardPage() {
  const { addToast } = useToast();

  // User info stored in state — fetched from a tiny endpoint on mount
  const [user, setUser] = useState<{ id: string; name: string; role: string } | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataHealth, setDataHealth] = useState<string | null>(null);

  // Modal state
  const [modal, setModal] = useState<{
    mode: 'create' | 'edit' | 'view';
    task?: Task;
    initialStatus?: Status;
  } | null>(null);

  // Filters
  const [filters, setFilters] = useState<FilterState>({ assignees: [], search: '', overdueOnly: false });

  // DnD state
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const isDragging = useRef(false);

  // Undo/Redo stacks
  const undoStack = useRef<MoveRecord[]>([]);
  const redoStack = useRef<MoveRecord[]>([]);

  // ── Fetch user identity ─────────────────────────────────────────────────
  useEffect(() => {
    fetch('/api/auth/me')
      .then(r => r.json())
      .then(d => {
        if (d.ok) setUser(d.data);
      })
      .catch(() => {});
  }, []);

  // ── Fetch tasks ─────────────────────────────────────────────────────────
  const fetchTasks = useCallback(async () => {
    try {
      const res = await fetch('/api/tasks');
      if (!res.ok) return;
      const json = await res.json();
      setTasks(json.data || []);
    } catch { /* silent */ } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchTasks(); }, [fetchTasks]);

  // ── Real-time live updates ──────────────────────────────────────────────
  useLive(fetchTasks, isDragging);

  // ── Keyboard undo/redo ──────────────────────────────────────────────────
  useEffect(() => {
    const handler = async (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        if (e.shiftKey) {
          e.preventDefault();
          await replayRedo();
        } else {
          e.preventDefault();
          await replayUndo();
        }
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  });

  const replayUndo = async () => {
    const record = undoStack.current.pop();
    if (!record) { addToast('Nothing to undo', 'info'); return; }
    try {
      // Find the task's current position in fromStatus column
      const colTasks = tasks.filter(t => t.status === record.fromStatus && t.id !== record.id);
      const newPosition = Math.min(record.fromPosition, colTasks.length);
      const res = await fetch('/api/tasks/move', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: record.id, status: record.fromStatus, position: newPosition }),
      });
      if (!res.ok) { const j = await res.json(); throw new Error(j.error); }
      redoStack.current.push(record);
      addToast('Undo', 'info', 2000);
      fetchTasks();
    } catch (err) {
      undoStack.current.push(record); // put it back
      addToast(err instanceof Error ? err.message : 'Undo failed', 'error');
    }
  };

  const replayRedo = async () => {
    const record = redoStack.current.pop();
    if (!record) { addToast('Nothing to redo', 'info'); return; }
    try {
      const colTasks = tasks.filter(t => t.status === record.toStatus && t.id !== record.id);
      const newPosition = Math.min(record.toPosition, colTasks.length);
      const res = await fetch('/api/tasks/move', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: record.id, status: record.toStatus, position: newPosition }),
      });
      if (!res.ok) { const j = await res.json(); throw new Error(j.error); }
      undoStack.current.push(record);
      addToast('Redo', 'info', 2000);
      fetchTasks();
    } catch (err) {
      redoStack.current.push(record);
      addToast(err instanceof Error ? err.message : 'Redo failed', 'error');
    }
  };

  // ── DnD sensors ────────────────────────────────────────────────────────
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const getTaskById = (id: string) => tasks.find(t => t.id === id);

  // ── DnD handlers ────────────────────────────────────────────────────────
  const handleDragStart = (event: DragStartEvent) => {
    const task = getTaskById(event.active.id as string);
    if (task) {
      setActiveTask(task);
      isDragging.current = true;
    }
  };

  const handleDragOver = (event: DragOverEvent) => {
    setOverId(event.over?.id as string ?? null);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    isDragging.current = false;
    setActiveTask(null);
    setOverId(null);

    const { active, over } = event;
    if (!over || !active) return;

    const draggedTask = getTaskById(active.id as string);
    if (!draggedTask) return;

    // Determine target column and position
    let targetStatus: Status;
    let targetPosition: number;

    const overTask = getTaskById(over.id as string);
    if (overTask) {
      targetStatus = overTask.status;
      const colTasks = tasks
        .filter(t => t.status === overTask.status)
        .sort((a, b) => a.position - b.position);
      targetPosition = colTasks.findIndex(t => t.id === overTask.id);
    } else {
      // Dropped on column itself
      targetStatus = over.id as Status;
      const colTasks = tasks
        .filter(t => t.status === targetStatus)
        .sort((a, b) => a.position - b.position);
      targetPosition = colTasks.length;
    }

    const fromStatus = draggedTask.status;
    const fromPosition = draggedTask.position;

    // No-op if same place
    if (fromStatus === targetStatus && fromPosition === targetPosition) return;

    // Member: block Done column moves
    if (user?.role === 'member' && (fromStatus === 'Done' || targetStatus === 'Done')) {
      addToast('Members cannot move tasks into or out of Done', 'error');
      return;
    }

    // Optimistic UI update
    setTasks(prev =>
      prev.map(t =>
        t.id === draggedTask.id ? { ...t, status: targetStatus, position: targetPosition } : t
      )
    );

    try {
      const res = await fetch('/api/tasks/move', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: draggedTask.id, status: targetStatus, position: targetPosition }),
      });

      const json = await res.json();

      if (!res.ok) {
        // Revert
        await fetchTasks();
        if (res.status === 409) {
          addToast(`WIP limit reached for ${targetStatus}`, 'warning');
        } else if (res.status === 403) {
          addToast('Permission denied', 'error');
        } else {
          addToast(json.error || 'Move failed', 'error');
        }
        return;
      }

      // Push to undo stack (max 10)
      const record: MoveRecord = { id: draggedTask.id, fromStatus, fromPosition, toStatus: targetStatus, toPosition: targetPosition };
      undoStack.current.push(record);
      if (undoStack.current.length > 10) undoStack.current.shift();
      redoStack.current = []; // clear redo on new move

      await fetchTasks();
    } catch {
      await fetchTasks();
      addToast('Move failed', 'error');
    }
  };

  // ── Derived data ────────────────────────────────────────────────────────
  const tasksByStatus = (status: Status) =>
    tasks.filter(t => t.status === status).sort((a, b) => a.position - b.position);

  const filteredByStatus = (status: Status) =>
    applyFilters(tasksByStatus(status), filters);

  const columnHours = (status: Status) =>
    tasksByStatus(status).reduce((s, t) => s + (t.estimate_hours || 0), 0);

  const weekHours = tasksByStatus('Done')
    .filter(t => isDateInWeek(t.completed_date))
    .reduce((s, t) => s + (t.estimate_hours || 0), 0);

  const isMember = user?.role === 'member';
  const canCreate = user?.role === 'admin' || user?.role === 'manager';

  // ── Loading / skeleton ─────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
        {user && (
          <TopBar
            userId={user.id}
            userName={user.name}
            userRole={user.role}
            dataHealthBadge={dataHealth}
          />
        )}
        <div className="max-w-screen-2xl mx-auto px-4 py-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {COLUMNS.map(col => (
              <div key={col.id} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
                <div className="h-5 bg-gray-200 dark:bg-gray-700 rounded animate-pulse w-24" />
                {[1, 2, 3].map(i => (
                  <div key={i} className="h-24 bg-gray-100 dark:bg-gray-700 rounded-lg animate-pulse" />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      {user && (
        <TopBar
          userId={user.id}
          userName={user.name}
          userRole={user.role}
          dataHealthBadge={dataHealth}
          onImport={fetchTasks}
          onReset={fetchTasks}
        />
      )}

      <div className="max-w-screen-2xl mx-auto px-4 py-4">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <Filters tasks={tasks} filters={filters} onChange={setFilters} />
          <div className="flex items-center gap-2 text-xs text-gray-400 dark:text-gray-500">
            {undoStack.current.length > 0 && (
              <span>
                <kbd className="px-1 py-0.5 bg-gray-100 dark:bg-gray-700 rounded text-gray-500 dark:text-gray-400 font-mono">Ctrl+Z</kbd> undo
                {' · '}
                <kbd className="px-1 py-0.5 bg-gray-100 dark:bg-gray-700 rounded text-gray-500 dark:text-gray-400 font-mono">Ctrl+Shift+Z</kbd> redo
              </span>
            )}
          </div>
        </div>

        {/* Board */}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
        >
          {/* Mobile: tab bar */}
          <div className="board-columns grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {COLUMNS.map(col => {
              const allColTasks = tasksByStatus(col.id);
              const visibleTasks = filteredByStatus(col.id);
              const isLocked = col.id === 'Done' && isMember;
              const atWip = col.wip !== null && allColTasks.length >= col.wip;

              return (
                <div
                  key={col.id}
                  className="flex flex-col bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden"
                >
                  {/* Column header */}
                  <div className={`px-4 py-3 border-b border-gray-100 dark:border-gray-700 ${
                    atWip ? 'bg-amber-50 dark:bg-amber-900/20' : 'bg-gray-50 dark:bg-gray-800'
                  }`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-sm text-gray-800 dark:text-gray-100">{col.label}</h3>
                        {isLocked && <span title="Done column is locked for members">🔒</span>}
                        {atWip && !isLocked && (
                          <span className="text-xs px-1.5 py-0.5 bg-amber-100 dark:bg-amber-800/40 text-amber-700 dark:text-amber-300 rounded font-medium">
                            WIP max
                          </span>
                        )}
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-bold text-gray-700 dark:text-gray-200">
                          {allColTasks.length}
                          {col.wip && (
                            <span className="text-gray-400 dark:text-gray-500 font-normal">/{col.wip}</span>
                          )}
                        </span>
                        <div className="text-xs text-gray-400 dark:text-gray-500">
                          {columnHours(col.id)}h total
                          {col.id === 'Done' && weekHours > 0 && (
                            <span className="text-emerald-600 dark:text-emerald-400 ml-1">· {weekHours}h this week</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Cards */}
                  <div className="flex-1 p-3 space-y-2 overflow-y-auto max-h-[calc(100vh-220px)]">
                    <ColumnDroppable id={col.id} isDoneLocked={isLocked}>
                      <SortableContext
                        items={allColTasks.map(t => t.id)}
                        strategy={verticalListSortingStrategy}
                      >
                        {visibleTasks.length === 0 ? (
                          <div className="py-8 text-center text-sm text-gray-300 dark:text-gray-600 select-none">
                            {allColTasks.length > 0 ? 'No tasks match filters' : 'Drop tasks here'}
                          </div>
                        ) : (
                          visibleTasks.map(task => (
                            <TaskCard
                              key={task.id}
                              task={task}
                              disabled={isLocked}
                              userRole={user?.role || 'member'}
                              onEdit={t => setModal({ mode: 'edit', task: t })}
                              onView={t => setModal({ mode: 'view', task: t })}
                            />
                          ))
                        )}
                      </SortableContext>
                    </ColumnDroppable>
                  </div>

                  {/* Add task button */}
                  {canCreate && col.id !== 'Done' && (
                    <div className="px-3 pb-3">
                      <button
                        onClick={() => setModal({ mode: 'create', initialStatus: col.id })}
                        className="w-full flex items-center justify-center gap-1.5 py-2 text-sm text-gray-400 dark:text-gray-500 hover:text-blue-500 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors border border-dashed border-gray-200 dark:border-gray-600 hover:border-blue-300 dark:hover:border-blue-600"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                        </svg>
                        Add task
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Drag overlay */}
          <DragOverlay>
            {activeTask && (
              <div className="rotate-2 scale-105 shadow-2xl opacity-90">
                <TaskCard
                  task={activeTask}
                  userRole={user?.role || 'member'}
                  isBeingDragged
                />
              </div>
            )}
          </DragOverlay>
        </DndContext>
      </div>

      {/* Task modal */}
      {modal && user && (
        <TaskModal
          mode={modal.mode}
          task={modal.task}
          initialStatus={modal.initialStatus}
          userRole={user.role}
          onClose={() => setModal(null)}
          onSaved={fetchTasks}
        />
      )}
    </div>
  );
}
