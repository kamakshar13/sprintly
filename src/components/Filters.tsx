'use client';

import { useState, useEffect, useCallback } from 'react';
import { Task } from '@/lib/types';

export interface FilterState {
  assignees: string[];
  search: string;
  overdueOnly: boolean;
}

interface FiltersProps {
  tasks: Task[];
  filters: FilterState;
  onChange: (f: FilterState) => void;
}

export function applyFilters(tasks: Task[], filters: FilterState): Task[] {
  return tasks.filter(task => {
    if (filters.overdueOnly) {
      const isDone = task.status === 'Done';
      if (isDone) return false;
      if (!task.due_date) return false;
      const isOverdue = new Date(task.due_date) < new Date();
      if (!isOverdue) return false;
    }
    if (filters.assignees.length > 0) {
      const assignee = task.assignee || 'Unassigned';
      if (!filters.assignees.includes(assignee)) return false;
    }
    if (filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      if (!task.title.toLowerCase().includes(q)) return false;
    }
    return true;
  });
}

export default function Filters({ tasks, filters, onChange }: FiltersProps) {
  const [searchInput, setSearchInput] = useState(filters.search);
  const [open, setOpen] = useState(false);

  // Debounce search 300ms
  useEffect(() => {
    const t = setTimeout(() => {
      onChange({ ...filters, search: searchInput });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  // Collect unique assignees from all tasks
  const allAssignees = Array.from(
    new Set(tasks.map(t => t.assignee || 'Unassigned'))
  ).sort();

  const toggleAssignee = (name: string) => {
    const next = filters.assignees.includes(name)
      ? filters.assignees.filter(a => a !== name)
      : [...filters.assignees, name];
    onChange({ ...filters, assignees: next });
  };

  const activeCount =
    (filters.assignees.length > 0 ? 1 : 0) +
    (filters.search.trim() ? 1 : 0) +
    (filters.overdueOnly ? 1 : 0);

  const clearAll = () => {
    setSearchInput('');
    onChange({ assignees: [], search: '', overdueOnly: false });
  };

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {/* Search */}
      <div className="relative">
        <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          type="text"
          value={searchInput}
          onChange={e => setSearchInput(e.target.value)}
          placeholder="Search tasks…"
          className="pl-8 pr-3 py-1.5 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 w-44"
        />
        {searchInput && (
          <button
            onClick={() => setSearchInput('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
          >
            ✕
          </button>
        )}
      </div>

      {/* Assignee dropdown */}
      <div className="relative">
        <button
          onClick={() => setOpen(o => !o)}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-sm border rounded-lg transition-colors ${
            filters.assignees.length > 0
              ? 'border-blue-400 bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
              : 'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700'
          }`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
          Assignee
          {filters.assignees.length > 0 && (
            <span className="ml-0.5 text-xs font-bold">({filters.assignees.length})</span>
          )}
          <svg className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {open && (
          <div className="absolute top-full left-0 mt-1 w-52 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg z-30 py-1">
            {allAssignees.map(name => (
              <label key={name} className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer text-sm text-gray-700 dark:text-gray-200">
                <input
                  type="checkbox"
                  checked={filters.assignees.includes(name)}
                  onChange={() => toggleAssignee(name)}
                  className="rounded border-gray-300"
                />
                <div className="w-5 h-5 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 text-white text-xs flex items-center justify-center font-bold">
                  {name === 'Unassigned' ? '?' : name.charAt(0).toUpperCase()}
                </div>
                <span className="truncate">{name}</span>
              </label>
            ))}
            {allAssignees.length === 0 && (
              <p className="px-3 py-2 text-sm text-gray-400">No assignees</p>
            )}
          </div>
        )}
      </div>

      {/* Overdue toggle */}
      <button
        onClick={() => onChange({ ...filters, overdueOnly: !filters.overdueOnly })}
        className={`flex items-center gap-1.5 px-3 py-1.5 text-sm border rounded-lg transition-colors ${
          filters.overdueOnly
            ? 'border-red-400 bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300'
            : 'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700'
        }`}
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
        Overdue only
      </button>

      {/* Clear all */}
      {activeCount > 0 && (
        <button
          onClick={clearAll}
          className="px-3 py-1.5 text-sm text-gray-500 dark:text-gray-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"
        >
          Clear filters ({activeCount})
        </button>
      )}
    </div>
  );
}
