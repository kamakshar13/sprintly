'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Task } from '@/lib/types';
import { formatDate, isOverdue } from '@/lib/dates';

interface TaskCardProps {
  task: Task;
  disabled?: boolean;
  onEdit?: (task: Task) => void;
  onView?: (task: Task) => void;
  userRole: string;
  isBeingDragged?: boolean;
}

const priorityColors: Record<string, string> = {
  high: 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-700',
  med:  'bg-yellow-100 dark:bg-yellow-900/40 text-yellow-700 dark:text-yellow-300 border border-yellow-200 dark:border-yellow-700',
  low:  'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-600',
};

const priorityLabel: Record<string, string> = { high: 'High', med: 'Med', low: 'Low' };

export default function TaskCard({ task, disabled, onEdit, onView, userRole, isBeingDragged }: TaskCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    disabled,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  const overdue = isOverdue(task.due_date, task.status);
  const canEdit = userRole === 'admin' || userRole === 'manager';

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`bg-white dark:bg-gray-800 rounded-lg border transition-shadow select-none
        ${isDragging ? 'shadow-2xl ring-2 ring-blue-400' : 'shadow-sm hover:shadow-md border-gray-200 dark:border-gray-700'}
        ${disabled ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'}
      `}
      {...attributes}
      {...listeners}
    >
      <div className="p-3 space-y-2">
        {/* Header row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-1.5 flex-1 min-w-0">
            {task.has_warning && (
              <span title="Data warning" className="text-amber-500 shrink-0 mt-0.5">⚠</span>
            )}
            <p
              className="text-sm font-medium text-gray-900 dark:text-white leading-snug line-clamp-2 cursor-pointer hover:text-blue-600 dark:hover:text-blue-400"
              onClick={(e) => {
                e.stopPropagation();
                onView?.(task);
              }}
            >
              {task.title}
            </p>
          </div>
          {canEdit && (
            <button
              className="shrink-0 p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                onEdit?.(task);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label="Edit task"
              title="Edit task"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
            </button>
          )}
        </div>

        {/* Labels */}
        {task.labels && task.labels.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {task.labels.slice(0, 3).map((label) => (
              <span
                key={label}
                className="px-1.5 py-0.5 text-xs bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-300 rounded font-medium"
              >
                {label}
              </span>
            ))}
            {task.labels.length > 3 && (
              <span className="px-1.5 py-0.5 text-xs text-gray-400">+{task.labels.length - 3}</span>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          {/* Assignee */}
          <div className="flex items-center gap-1.5 min-w-0">
            <div
              className="w-5 h-5 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 text-white text-xs flex items-center justify-center font-bold shrink-0"
              title={task.assignee || 'Unassigned'}
            >
              {task.assignee && task.assignee !== 'Unassigned'
                ? task.assignee.charAt(0).toUpperCase()
                : '?'}
            </div>
            <span className="text-xs text-gray-500 dark:text-gray-400 truncate max-w-[70px]">
              {task.assignee || 'Unassigned'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Priority badge */}
            <span className={`px-1.5 py-0.5 text-xs rounded font-medium ${priorityColors[task.priority] || priorityColors.low}`}>
              {priorityLabel[task.priority] || task.priority}
            </span>

            {/* Estimate */}
            {task.estimate_hours > 0 && (
              <span className="text-xs text-gray-400 dark:text-gray-500">
                {task.estimate_hours}h
              </span>
            )}
          </div>
        </div>

        {/* Due date */}
        {task.due_date && (
          <div className={`text-xs flex items-center gap-1 ${overdue ? 'text-red-500 dark:text-red-400 font-medium' : 'text-gray-400 dark:text-gray-500'}`}>
            <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            {overdue && '⚠ '}{formatDate(task.due_date)}
          </div>
        )}
      </div>
    </div>
  );
}
