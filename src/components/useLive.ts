'use client';

import { useEffect, useRef } from 'react';

/**
 * useLive — real-time board updates.
 * If NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY are set,
 * uses Supabase Realtime. Otherwise falls back to SSE stream with 5s polling fallback.
 * Skips refetch while isDragging is true.
 */
export function useLive(
  onChanged: () => void,
  isDragging: React.MutableRefObject<boolean>
) {
  const onChangedRef = useRef(onChanged);
  onChangedRef.current = onChanged;

  useEffect(() => {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (supabaseUrl && supabaseAnonKey) {
      // ── Supabase Realtime path ────────────────────────────────────────
      // Use a ref so the cleanup can unsubscribe even after async import resolves
      const channelRef: { current: { unsubscribe: () => void } | null } = { current: null };
      let cancelled = false;

      import('@/lib/supabaseBrowser').then(({ supabaseBrowser }) => {
        if (cancelled || !supabaseBrowser) return;
        const channelName = `board-live-${Math.random().toString(36).slice(2)}`;
        const ch = supabaseBrowser
          .channel(channelName)
          .on(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            'postgres_changes' as any,
            { event: '*', schema: 'public', table: 'tasks' },
            () => { if (!isDragging.current) onChangedRef.current(); }
          )
          .on(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            'postgres_changes' as any,
            { event: '*', schema: 'public', table: 'activity_log' },
            () => { if (!isDragging.current) onChangedRef.current(); }
          )
          .subscribe();
        channelRef.current = ch;
      });

      return () => {
        cancelled = true;
        channelRef.current?.unsubscribe();
      };
    }

    // ── SSE with polling fallback ─────────────────────────────────────
    let sse: EventSource | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let dead = false;

    function startPolling() {
      if (dead) return;
      pollTimer = setInterval(() => {
        if (!isDragging.current) onChangedRef.current();
      }, 5000);
    }

    try {
      sse = new EventSource('/api/stream');

      sse.addEventListener('message', (e: MessageEvent) => {
        try {
          const data = JSON.parse(e.data as string);
          if (data.type === 'change' && !isDragging.current) {
            onChangedRef.current();
          }
        } catch { /* ignore parse errors */ }
      });

      sse.onerror = () => {
        sse?.close();
        sse = null;
        if (!pollTimer) startPolling();
      };
    } catch {
      startPolling();
    }

    return () => {
      dead = true;
      sse?.close();
      if (pollTimer) clearInterval(pollTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
