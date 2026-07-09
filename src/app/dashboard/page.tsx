'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts';
import TopBar from '@/components/TopBar';
import { useToast } from '@/components/Toast';
import { useLive } from '@/components/useLive';

// ─── Types ─────────────────────────────────────────────────────────────────

interface Stats {
  tasksByStatus: Record<string, number>;
  hoursByAssignee: Record<string, number>;
  completedThisWeek: number;
  totalTasks: number;
}

interface ActivityItem {
  id: string;
  task_id: string | null;
  user_id: string;
  action: string;
  from_status: string | null;
  to_status: string | null;
  created_at: string;
  users: { name: string; avatar: string } | null;
  tasks: { title: string } | null;
}

interface User {
  id: string;
  name: string;
  role: string;
}

// ─── Colour palette ─────────────────────────────────────────────────────────

const STATUS_COLORS: Record<string, string> = {
  Backlog:      '#94a3b8',
  'In Progress': '#3b82f6',
  Review:        '#f59e0b',
  Done:          '#22c55e',
};

const ASSIGNEE_COLORS = [
  '#6366f1', '#ec4899', '#14b8a6', '#f97316',
  '#8b5cf6', '#0ea5e9', '#84cc16', '#e11d48',
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function formatAction(item: ActivityItem, currentUserName: string) {
  const actor = item.users?.name || 'Someone';
  const task = item.tasks?.title ? `"${item.tasks.title}"` : 'a task';
  switch (item.action) {
    case 'created':   return `${actor} created ${task}`;
    case 'moved':     return `${actor} moved ${task}: ${item.from_status} → ${item.to_status}`;
    case 'completed': return `${actor} completed ${task}`;
    case 'reordered': return `${actor} reordered ${task}`;
    case 'assigned':  return item.to_status === currentUserName
      ? `${actor} assigned ${task} · you`
      : `${actor} assigned ${task} to ${item.to_status}`;
    case 'unassigned': return `${actor} unassigned ${task}`;
    case 'deleted':   return `${actor} deleted a task`;
    case 'imported':  return `${actor} imported tasks`;
    case 'reset':     return `${actor} reset the board`;
    default:          return `${actor} performed ${item.action}`;
  }
}

const ACTION_ICONS: Record<string, string> = {
  created: '✚', moved: '⇒', completed: '✓', reordered: '↕',
  assigned: '👤', unassigned: '✗', deleted: '🗑', imported: '📥', reset: '↺',
};

const ACTION_COLORS: Record<string, string> = {
  created: 'text-green-500', moved: 'text-blue-500', completed: 'text-emerald-500',
  reordered: 'text-gray-400', assigned: 'text-purple-500', unassigned: 'text-orange-400',
  deleted: 'text-red-400', imported: 'text-teal-500', reset: 'text-amber-500',
};

// ─── Stat card ──────────────────────────────────────────────────────────────

function StatCard({ label, value, sub, color }: {
  label: string; value: string | number; sub?: string; color?: string;
}) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 shadow-sm">
      <p className="text-xs text-gray-400 uppercase tracking-wide font-medium">{label}</p>
      <p className={`text-3xl font-bold mt-1 ${color || 'text-gray-900 dark:text-white'}`}>{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-1">{sub}</p>}
    </div>
  );
}

// ─── Main ────────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const { addToast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const isDragging = useRef(false);

  // ── fetch user ───────────────────────────────────────────────────────────
  useEffect(() => {
    fetch('/api/auth/me')
      .then(r => r.json())
      .then(d => { if (d.ok) setUser(d.data); })
      .catch(() => {});
  }, []);

  // ── fetch stats + activity ───────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    try {
      const [sRes, aRes] = await Promise.all([
        fetch('/api/stats'),
        fetch('/api/activity?limit=30'),
      ]);
      if (sRes.ok) { const j = await sRes.json(); setStats(j.data); }
      if (aRes.ok) { const j = await aRes.json(); setActivity(j.data || []); }
    } catch { /* silent */ } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  useLive(fetchData, isDragging);

  // ── chart data ───────────────────────────────────────────────────────────
  const statusData = stats
    ? Object.entries(stats.tasksByStatus).map(([name, value]) => ({ name, value }))
    : [];

  const assigneeData = stats
    ? Object.entries(stats.hoursByAssignee)
        .filter(([, v]) => v > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([name, hours]) => ({ name, hours }))
    : [];

  const donePct = stats && stats.totalTasks > 0
    ? Math.round((stats.tasksByStatus['Done'] || 0) / stats.totalTasks * 100)
    : 0;

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
        {user && <TopBar userId={user.id} userName={user.name} userRole={user.role} />}
        <div className="max-w-screen-xl mx-auto px-4 py-6 space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1,2,3,4].map(i => (
              <div key={i} className="h-24 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 animate-pulse" />
            ))}
          </div>
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="h-64 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 animate-pulse" />
            <div className="h-64 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 animate-pulse" />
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
        />
      )}

      <div className="max-w-screen-xl mx-auto px-4 py-6 space-y-6">
        {/* Page title */}
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">Dashboard</h1>
          <p className="text-sm text-gray-400 mt-0.5">Team analytics and recent activity</p>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Total Tasks"
            value={stats?.totalTasks ?? 0}
          />
          <StatCard
            label="In Progress"
            value={stats?.tasksByStatus['In Progress'] ?? 0}
            sub="WIP limit: 5"
            color="text-blue-600 dark:text-blue-400"
          />
          <StatCard
            label="Done this week"
            value={`${stats?.completedThisWeek ?? 0}h`}
            sub="Estimate hours completed"
            color="text-emerald-600 dark:text-emerald-400"
          />
          <StatCard
            label="Completion"
            value={`${donePct}%`}
            sub={`${stats?.tasksByStatus['Done'] ?? 0} of ${stats?.totalTasks ?? 0} done`}
            color={donePct >= 50 ? 'text-green-600 dark:text-green-400' : 'text-gray-600 dark:text-gray-300'}
          />
        </div>

        {/* Charts row */}
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Tasks by status — Pie */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 shadow-sm">
            <h2 className="font-semibold text-sm text-gray-700 dark:text-gray-200 mb-4">Tasks by Status</h2>
            {statusData.every(d => d.value === 0) ? (
              <div className="h-52 flex items-center justify-center text-sm text-gray-400">No data yet</div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie
                    data={statusData}
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    dataKey="value"
                    label={({ name, value }) => `${name}: ${value}`}
                    labelLine
                  >
                    {statusData.map(entry => (
                      <Cell key={entry.name} fill={STATUS_COLORS[entry.name] || '#6366f1'} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => [`${v} tasks`, 'Count']} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Hours by Assignee — Bar */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 shadow-sm">
            <h2 className="font-semibold text-sm text-gray-700 dark:text-gray-200 mb-4">Estimate Hours by Assignee</h2>
            {assigneeData.length === 0 ? (
              <div className="h-52 flex items-center justify-center text-sm text-gray-400">No data yet</div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={assigneeData} margin={{ top: 4, right: 8, left: -8, bottom: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11 }}
                    angle={-35}
                    textAnchor="end"
                    interval={0}
                  />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v: number) => [`${v}h`, 'Hours']} />
                  <Bar dataKey="hours" radius={[4, 4, 0, 0]}>
                    {assigneeData.map((_, i) => (
                      <Cell key={i} fill={ASSIGNEE_COLORS[i % ASSIGNEE_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Status distribution bar */}
        {stats && stats.totalTasks > 0 && (
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 shadow-sm">
            <h2 className="font-semibold text-sm text-gray-700 dark:text-gray-200 mb-4">Status Distribution</h2>
            <div className="flex h-4 rounded-full overflow-hidden gap-0.5">
              {Object.entries(stats.tasksByStatus).map(([status, count]) => {
                if (!count) return null;
                const pct = (count / stats.totalTasks) * 100;
                return (
                  <div
                    key={status}
                    style={{ width: `${pct}%`, backgroundColor: STATUS_COLORS[status] }}
                    title={`${status}: ${count} tasks (${Math.round(pct)}%)`}
                    className="transition-all"
                  />
                );
              })}
            </div>
            <div className="flex flex-wrap gap-4 mt-3">
              {Object.entries(stats.tasksByStatus).map(([status, count]) => (
                <div key={status} className="flex items-center gap-1.5 text-sm">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: STATUS_COLORS[status] }} />
                  <span className="text-gray-600 dark:text-gray-300">{status}</span>
                  <span className="font-semibold text-gray-900 dark:text-white">{count}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Activity Feed */}
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
            <h2 className="font-semibold text-sm text-gray-700 dark:text-gray-200">Recent Activity</h2>
            <span className="text-xs text-gray-400">{activity.length} events</span>
          </div>

          {activity.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-400">
              No activity yet. Import tasks or start moving cards on the board.
            </div>
          ) : (
            <ul className="divide-y divide-gray-50 dark:divide-gray-700/50 max-h-[480px] overflow-y-auto">
              {activity.map(item => (
                <li key={item.id} className="flex items-start gap-3 px-5 py-3 hover:bg-gray-50 dark:hover:bg-gray-700/30 transition-colors">
                  {/* Icon */}
                  <div className={`w-7 h-7 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-sm shrink-0 ${ACTION_COLORS[item.action] || 'text-gray-400'}`}>
                    {ACTION_ICONS[item.action] || '·'}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-700 dark:text-gray-200 leading-snug">
                      {formatAction(item, user?.name || '')}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">{timeAgo(item.created_at)}</p>
                  </div>

                  {/* Timestamp */}
                  <time className="text-xs text-gray-300 dark:text-gray-600 shrink-0 hidden sm:block">
                    {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
