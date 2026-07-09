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
    
    // Clean dirty tasks
    const { cleaned, issuesFixed, tasksLoaded } = cleanTasks(dirtyTasks);
    
    // Delete existing tasks
    const { error: deleteError } = await supabase
      .from('tasks')
      .delete()
      .neq('id', 'dummy-id-that-does-not-exist'); // delete all
      
    if (deleteError) {
      return fail(500, `Failed to clear existing tasks: ${deleteError.message}`);
    }
    
    // Format tasks for insert (adding created_by)
    const tasksToInsert = cleaned.map(task => ({
      ...task,
      created_by: user.userId,
    }));
    
    // Insert cleaned tasks
    const { error: insertError } = await supabase
      .from('tasks')
      .insert(tasksToInsert);
      
    if (insertError) {
      return fail(500, `Failed to import tasks: ${insertError.message}`);
    }
    
    // Log activity
    await supabase.from('activity_log').insert({
      user_id: user.userId,
      action: 'imported',
    });
    
    // Notify clients of change
    notifyChange();
    
    return ok({ issuesFixed, tasksLoaded });
  });
}
