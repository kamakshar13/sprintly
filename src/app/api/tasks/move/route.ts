import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { ok, fail, guard } from '@/lib/response';
import { notifyChange } from '@/lib/events';
import { z } from 'zod';

const moveTaskSchema = z.object({
  id: z.string().min(1),
  status: z.enum(['Backlog', 'In Progress', 'Review', 'Done']),
  position: z.number().int().nonnegative(),
});

export async function PATCH(req: NextRequest) {
  return guard(async () => {
    const user = await requireAuth();
    
    const body = await req.json();
    const result = moveTaskSchema.safeParse(body);
    if (!result.success) {
      return fail(400, result.error.errors[0].message);
    }
    
    const { id, status: targetStatus, position: targetPosition } = result.data;
    
    // Fetch current task
    const { data: task, error: fetchError } = await supabase
      .from('tasks')
      .select('*')
      .eq('id', id)
      .single();
      
    if (fetchError || !task) {
      return fail(404, 'Task not found');
    }
    
    const sourceStatus = task.status;
    
    // Role-based restrictions: Members cannot move tasks in or out of Done
    if (user.role === 'member') {
      if (sourceStatus === 'Done' || targetStatus === 'Done') {
        return fail(403, 'Forbidden: Members cannot move tasks into or out of the Done column');
      }
    }
    
    // Check WIP limit if moving to a different column
    if (sourceStatus !== targetStatus) {
      if (targetStatus === 'In Progress' || targetStatus === 'Review') {
        const limit = targetStatus === 'In Progress' ? 5 : 3;
        const { count, error: countError } = await supabase
          .from('tasks')
          .select('*', { count: 'exact', head: true })
          .eq('status', targetStatus);
          
        if (countError) {
          return fail(500, `Failed to check WIP limit: ${countError.message}`);
        }
        
        if (count !== null && count >= limit) {
          return fail(409, `WIP limit exceeded for ${targetStatus} column (max ${limit} tasks)`);
        }
      }
    }
    
    // Fetch all tasks in source and destination columns to reindex
    const isSameColumn = sourceStatus === targetStatus;
    
    const { data: sourceTasks, error: srcError } = await supabase
      .from('tasks')
      .select('id, position')
      .eq('status', sourceStatus)
      .order('position', { ascending: true });
      
    if (srcError) {
      return fail(500, `Failed to fetch source column tasks: ${srcError.message}`);
    }
    
    const updates: { id: string; status: string; position: number; completed_date?: string | null }[] = [];
    const completedDate = targetStatus === 'Done' ? new Date().toISOString().split('T')[0] : null;
    
    if (isSameColumn) {
      // Reorder within the same column
      const tasks = sourceTasks.filter(t => t.id !== id);
      // Insert at target position
      tasks.splice(Math.min(targetPosition, tasks.length), 0, { id, position: targetPosition });
      
      // Map to sequential positions
      tasks.forEach((t, idx) => {
        updates.push({
          id: t.id,
          status: sourceStatus,
          position: idx,
        });
      });
    } else {
      // Move to a different column
      // Fetch target column tasks
      const { data: targetTasks, error: destError } = await supabase
        .from('tasks')
        .select('id, position')
        .eq('status', targetStatus)
        .order('position', { ascending: true });
        
      if (destError) {
        return fail(500, `Failed to fetch destination column tasks: ${destError.message}`);
      }
      
      // Source column: remove moving task
      const updatedSource = sourceTasks.filter(t => t.id !== id);
      updatedSource.forEach((t, idx) => {
        updates.push({
          id: t.id,
          status: sourceStatus,
          position: idx,
        });
      });
      
      // Destination column: insert moving task
      const updatedDest = [...targetTasks];
      updatedDest.splice(Math.min(targetPosition, updatedDest.length), 0, { id, position: targetPosition });
      updatedDest.forEach((t, idx) => {
        if (t.id === id) {
          updates.push({
            id: t.id,
            status: targetStatus,
            position: idx,
            completed_date: completedDate,
          });
        } else {
          updates.push({
            id: t.id,
            status: targetStatus,
            position: idx,
          });
        }
      });
    }
    
    // Save updates
    for (const update of updates) {
      const { error: updateError } = await supabase
        .from('tasks')
        .update({
          status: update.status,
          position: update.position,
          ...(update.completed_date !== undefined ? { completed_date: update.completed_date } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('id', update.id);
        
      if (updateError) {
        return fail(500, `Failed to update task positions: ${updateError.message}`);
      }
    }
    
    // Log activities
    await supabase.from('activity_log').insert({
      task_id: id,
      user_id: user.userId,
      action: 'moved',
      from_status: sourceStatus,
      to_status: targetStatus,
    });
    
    if (targetStatus === 'Done' && sourceStatus !== 'Done') {
      await supabase.from('activity_log').insert({
        task_id: id,
        user_id: user.userId,
        action: 'completed',
      });
    }
    
    notifyChange();
    
    // Return updated task
    const { data: updatedTask, error: finalError } = await supabase
      .from('tasks')
      .select('*')
      .eq('id', id)
      .single();
      
    if (finalError) {
      return fail(500, `Failed to fetch updated task: ${finalError.message}`);
    }
    
    return ok(updatedTask);
  });
}
