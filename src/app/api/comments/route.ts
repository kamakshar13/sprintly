import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { ok, fail, guard } from '@/lib/response';
import { z } from 'zod';

const createCommentSchema = z.object({
  task_id: z.string().min(1, 'task_id is required'),
  text: z.string().min(1, 'Comment text is required'),
});

export async function GET(req: NextRequest) {
  return guard(async () => {
    await requireAuth();

    const { searchParams } = new URL(req.url);
    const taskId = searchParams.get('task_id');

    if (!taskId) {
      return fail(400, 'task_id query parameter is required');
    }

    const { data: comments, error } = await supabase
      .from('comments')
      .select('*, users(name, avatar)')
      .eq('task_id', taskId)
      .order('created_at', { ascending: true });

    if (error) {
      return fail(500, `Failed to fetch comments: ${error.message}`);
    }

    return ok(comments);
  });
}

export async function POST(req: NextRequest) {
  return guard(async () => {
    const user = await requireAuth();

    const body = await req.json();
    const result = createCommentSchema.safeParse(body);
    if (!result.success) {
      return fail(400, result.error.errors[0].message);
    }

    const { task_id, text } = result.data;

    // Verify task exists
    const { data: task, error: taskError } = await supabase
      .from('tasks')
      .select('id')
      .eq('id', task_id)
      .single();

    if (taskError || !task) {
      return fail(404, 'Task not found');
    }

    const { data: comment, error } = await supabase
      .from('comments')
      .insert({
        task_id,
        user_id: user.userId,
        text,
      })
      .select('*, users(name, avatar)')
      .single();

    if (error) {
      return fail(500, `Failed to create comment: ${error.message}`);
    }

    return ok(comment);
  });
}
