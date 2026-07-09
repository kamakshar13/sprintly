import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { eventBus } from '@/lib/events';

export async function GET(req: NextRequest) {
  try {
    await requireAuth();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      // Send initial connection event
      controller.enqueue(encoder.encode('data: {"type":"connected"}\n\n'));

      // Subscribe to change events
      const unsubscribe = eventBus.subscribe(() => {
        try {
          controller.enqueue(encoder.encode('data: {"type":"change"}\n\n'));
        } catch {
          // Stream closed
        }
      });

      // Keep-alive ping every 20 seconds
      const pingInterval = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': ping\n\n'));
        } catch {
          clearInterval(pingInterval);
          unsubscribe();
        }
      }, 20000);

      // Cleanup on abort
      req.signal.addEventListener('abort', () => {
        clearInterval(pingInterval);
        unsubscribe();
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
