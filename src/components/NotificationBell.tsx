'use client';

import { useState, useEffect, useRef } from 'react';
import { useToast } from './Toast';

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

interface NotificationBellProps {
  currentUserId: string;
  currentUserName: string;
}

export default function NotificationBell({ currentUserId, currentUserName }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [lastSeen, setLastSeen] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('notif-last-seen') || new Date(0).toISOString();
    }
    return new Date(0).toISOString();
  });
  const panelRef = useRef<HTMLDivElement>(null);
  const { addToast } = useToast();
  const prevItemsRef = useRef<Set<string>>(new Set());

  const fetchActivity = async () => {
    try {
      const res = await fetch('/api/activity?limit=20');
      if (!res.ok) return;
      const json = await res.json();
      const newItems: ActivityItem[] = json.data || [];

      // Detect new items from OTHER users (not own actions, not reorders)
      const newIds = new Set<string>(newItems.map(i => i.id));
      for (const item of newItems) {
        if (!prevItemsRef.current.has(item.id) && prevItemsRef.current.size > 0) {
          // New item arrived
          if (item.user_id !== currentUserId && item.action !== 'reordered') {
            const actor = item.users?.name || 'Someone';
            const taskTitle = item.tasks?.title || 'a task';
            let msg = `${actor} ${item.action} ${taskTitle}`;

            // Highlight if assigned to current user
            if (item.action === 'assigned' && item.to_status === currentUserName) {
              msg = `${actor} assigned "${taskTitle}" to you`;
              addToast(msg, 'info', 6000);
            } else {
              addToast(msg, 'info', 4000);
            }
          }
        }
      }

      prevItemsRef.current = newIds;
      setItems(newItems);

      // Recount unread
      const count = newItems.filter(i => i.created_at > lastSeen && i.user_id !== currentUserId).length;
      setUnread(count);
    } catch {
      // Silently fail
    }
  };

  useEffect(() => {
    fetchActivity();
    const interval = setInterval(fetchActivity, 10000);
    return () => clearInterval(interval);
  }, [lastSeen]);

  // Close panel on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  const handleOpen = () => {
    setOpen(o => !o);
    if (!open) {
      const now = new Date().toISOString();
      setLastSeen(now);
      setUnread(0);
      localStorage.setItem('notif-last-seen', now);
    }
  };

  function formatAction(item: ActivityItem) {
    const actor = item.users?.name || 'Someone';
    const task = item.tasks?.title ? `"${item.tasks.title}"` : 'a task';
    const isYou = item.to_status === currentUserName && item.action === 'assigned';
    switch (item.action) {
      case 'created': return `${actor} created ${task}`;
      case 'moved': return `${actor} moved ${task}: ${item.from_status} → ${item.to_status}`;
      case 'completed': return `${actor} completed ${task}`;
      case 'reordered': return `${actor} reordered ${task}`;
      case 'assigned': return isYou
        ? `${actor} assigned ${task} · you`
        : `${actor} assigned ${task} to ${item.to_status}`;
      case 'unassigned': return `${actor} unassigned ${task}`;
      case 'deleted': return `${actor} deleted a task`;
      case 'imported': return `${actor} imported tasks`;
      case 'reset': return `${actor} reset the board`;
      default: return `${actor} performed ${item.action}`;
    }
  }

  function timeAgo(iso: string) {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  }

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={handleOpen}
        className="relative p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors text-gray-600 dark:text-gray-300"
        aria-label="Notifications"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        {unread > 0 && (
          <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 text-white text-xs rounded-full flex items-center justify-center font-bold leading-none">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 z-50 max-h-96 overflow-y-auto">
          <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
            <span className="font-semibold text-sm text-gray-900 dark:text-white">Activity</span>
            <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-xs">✕</button>
          </div>
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-gray-400">No recent activity</div>
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-gray-700">
              {items.map(item => {
                const isNew = item.created_at > lastSeen && item.user_id !== currentUserId;
                const isForYou = item.action === 'assigned' && item.to_status === currentUserName;
                return (
                  <li
                    key={item.id}
                    className={`px-4 py-3 text-sm ${
                      isForYou
                        ? 'bg-blue-50 dark:bg-blue-900/20'
                        : isNew
                        ? 'bg-gray-50 dark:bg-gray-700/40'
                        : ''
                    }`}
                  >
                    <p className="text-gray-800 dark:text-gray-200 leading-snug">
                      {formatAction(item)}
                    </p>
                    <p className="text-gray-400 text-xs mt-0.5">{timeAgo(item.created_at)}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
