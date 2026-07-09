'use client';

import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { useState } from 'react';
import ThemeToggle from './ThemeToggle';
import NotificationBell from './NotificationBell';
import { useToast } from './Toast';

interface TopBarProps {
  userId: string;
  userName: string;
  userRole: string;
  dataHealthBadge?: string | null;
  onImport?: () => void;
  onReset?: () => void;
}

export default function TopBar({
  userId,
  userName,
  userRole,
  dataHealthBadge,
  onImport,
  onReset,
}: TopBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { addToast } = useToast();
  const [importing, setImporting] = useState(false);
  const [resetting, setResetting] = useState(false);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/login');
    } catch {
      addToast('Logout failed', 'error');
    }
  };

  const handleImport = async () => {
    setImporting(true);
    try {
      const res = await fetch('/api/import', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      addToast(`Imported: ${json.data.issuesFixed} issues fixed · ${json.data.tasksLoaded} tasks loaded`, 'success');
      onImport?.();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Import failed', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleReset = async () => {
    if (!confirm('Reset board to original imported data? This cannot be undone.')) return;
    setResetting(true);
    try {
      const res = await fetch('/api/board/reset', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      addToast('Board reset to original data', 'success');
      onReset?.();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Reset failed', 'error');
    } finally {
      setResetting(false);
    }
  };

  const isBoard = pathname === '/board';
  const isDashboard = pathname === '/dashboard';

  return (
    <header className="sticky top-0 z-40 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 shadow-sm">
      <div className="max-w-screen-2xl mx-auto px-4 h-14 flex items-center gap-4">
        {/* Logo */}
        <Link href="/board" className="flex items-center gap-2 font-bold text-lg text-blue-600 dark:text-blue-400 shrink-0">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
          Sprintly
        </Link>

        {/* Nav */}
        <nav className="flex items-center gap-1">
          <Link
            href="/board"
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              isBoard
                ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
            }`}
          >
            Board
          </Link>
          <Link
            href="/dashboard"
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              isDashboard
                ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
            }`}
          >
            Dashboard
          </Link>
        </nav>

        {/* Data Health Badge */}
        {dataHealthBadge && (
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-700 rounded-full text-xs text-emerald-700 dark:text-emerald-300 font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            {dataHealthBadge}
          </div>
        )}

        <div className="flex-1" />

        {/* Actions */}
        <div className="flex items-center gap-2">
          {(userRole === 'admin' || userRole === 'manager') && (
            <>
              <button
                onClick={handleImport}
                disabled={importing}
                className="hidden sm:flex items-center gap-1 px-3 py-1.5 text-sm bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors disabled:opacity-50"
              >
                {importing ? 'Importing…' : 'Import'}
              </button>
              <button
                onClick={handleReset}
                disabled={resetting}
                className="hidden sm:flex items-center gap-1 px-3 py-1.5 text-sm bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors disabled:opacity-50"
              >
                {resetting ? 'Resetting…' : 'Reset Board'}
              </button>
            </>
          )}

          <NotificationBell currentUserId={userId} currentUserName={userName} />
          <ThemeToggle />

          {/* User pill */}
          <div className="flex items-center gap-2 pl-2 border-l border-gray-200 dark:border-gray-600">
            <div className="w-7 h-7 rounded-full bg-blue-500 text-white text-xs flex items-center justify-center font-bold">
              {userName.charAt(0).toUpperCase()}
            </div>
            <span className="hidden sm:block text-sm text-gray-700 dark:text-gray-200 max-w-[100px] truncate">
              {userName}
            </span>
            <span className="hidden md:block text-xs px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 font-medium">
              {userRole}
            </span>
            <button
              onClick={handleLogout}
              className="text-xs text-gray-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"
              title="Sign out"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
