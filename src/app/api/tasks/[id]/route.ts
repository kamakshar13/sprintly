import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { ok, fail, guard } from '@/lib/response';
import { notifyChange } from '@/lib/events';
import { z } from 'zod';

const updateTaskSchema = z.object({
  title: z.string().min(1, 'Title is required').optional(),
  description: z.string().optional().nullable(),
  assignee: z.string().optional().nullable(),
  priority: z.enum(['low', 'med', 'high']).optional(),
  labels: z.array(z.string()).optional(),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format (YYYY-MM-DD)').optional().nullable().or(z.literal('')),
  estimate_hours: z.number().int().nonnegative().optional(),
}).strict(); // Block status and position updates here

interface RouteParams {
  params: {
    id: string;
  };
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  return guard(async () => {
    const user = await requireAuth();
    const { id } = params;
    
    // Role check: Only manager and admin can edit tasks
    if (user.role !== 'admin' && user.role !== 'manager') {
      return fail(403, 'Forbidden: Only managers and admins can edit tasks');
    }
    
    const body = await req.json();
    const result = updateTaskSchema.safeParse(body);
    if (!result.success) {
      return fail(400, result.error.errors[0].message);
    }
    
    const updates = result.data;
    
    // Retrieve current task to check assignee change
    const { data: task, error: fetchError } = await supabase
      .from('tasks')
      .select('*')
      .eq('id', id)
      .single();
      
    if (fetchError || !task) {
      return fail(404, 'Task not found');
    }
    
    // Build update object
    const taskUpdates: any = {
      updated_at: new Date().toISOString(),
    };
    if (updates.title !== undefined) taskUpdates.title = updates.title;
    if (updates.description !== undefined) taskUpdates.description = updates.description || null;
    if (updates.assignee !== undefined) taskUpdates.assignee = updates.assignee || 'Unassigned';
    if (updates.priority !== undefined) taskUpdates.priority = updates.priority;
    if (updates.labels !== undefined) taskUpdates.labels = updates.labels;
    if (updates.due_date !== undefined) taskUpdates.due_date = updates.due_date || null;
    if (updates.estimate_hours !== undefined) taskUpdates.estimate_hours = updates.estimate_hours;
    
    // Perform update
    const { data: updatedTask, error: updateError } = await supabase
      .from('tasks')
      .update(taskUpdates)
      .eq('id', id)
      .select('*')
      .single();
      
    if (updateError) {
      return fail(500, `Failed to update task: ${updateError.message}`);
    }
    
    // Log assignee change if any
    const oldAssignee = task.assignee || 'Unassigned';
    const newAssignee = updatedTask.assignee || 'Unassigned';
    
    if (oldAssignee !== newAssignee) {
      const action = newAssignee === 'Unassigned' ? 'unassigned' : 'assigned';
      await supabase.from('activity_log').insert({
        task_id: id,
        user_id: user.userId,
        action,
        from_status: oldAssignee,
        to_status: newAssignee,
      });
    }
    
    notifyChange();
    
    return ok(updatedTask);
  });
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  return guard(async () => {
    const user = await requireAuth();
    const { id } = params;
    
    // Role check: Only manager and admin can delete tasks
    if (user.role !== 'admin' && user.role !== 'manager') {
      return fail(403, 'Forbidden: Only managers and admins can delete tasks');
    }
    
    // Retrieve current task details before deletion (e.g. for potential logging)
    const { data: task, error: fetchError } = await supabase
      .from('tasks')
      .select('*')
      .eq('id', id)
      .single();
      
    if (fetchError || !task) {
      return fail(404, 'Task not found');
    }
    
    const { error: deleteError } = await supabase
      .from('tasks')
      .delete()
      .eq('id', id);
      
    if (deleteError) {
      return fail(500, `Failed to delete task: ${deleteError.message}`);
    }
    
    // Log deletion activity (set task_id to null so it doesn't get cascade-deleted)
    await supabase.from('activity_log').insert({
      task_id: null,
      user_id: user.userId,
      action: 'deleted',
      from_status: task.title, // store task title in from_status as metadata
    });
    
    notifyChange();
    
    return ok({ message: 'Task deleted successfully' });
  });
}
