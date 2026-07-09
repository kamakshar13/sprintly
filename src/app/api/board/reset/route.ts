import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { cleanTasks } from '@/lib/clean';
import { ok, fail, guard } from '@/lib/response';
import { notifyChange } from '@/lib/events';
import dirtyTasks from '@/data/tasks.json';

export async function POST(req: NextRequest) {
  return guard(async () => {
    const user = await requireAuth();

    // Clean original tasks
    const { cleaned, issuesFixed, tasksLoaded } = cleanTasks(dirtyTasks);

    // Wipe existing tasks
    const { error: deleteError } = await supabase
      .from('tasks')
      .delete()
      .neq('id', 'dummy-id-that-does-not-exist');

    if (deleteError) {
      return fail(500, `Failed to clear tasks: ${deleteError.message}`);
    }

    // Re-insert original cleaned tasks
    const tasksToInsert = cleaned.map(task => ({
      ...task,
      created_by: user.userId,
    }));

    const { error: insertError } = await supabase
      .from('tasks')
      .insert(tasksToInsert);

    if (insertError) {
      return fail(500, `Failed to reset tasks: ${insertError.message}`);
    }

    // Log reset activity
    await supabase.from('activity_log').insert({
      user_id: user.userId,
      action: 'reset',
    });

    notifyChange();

    return ok({ issuesFixed, tasksLoaded, message: 'Board reset to original data' });
  });
}
