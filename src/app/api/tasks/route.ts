import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { ok, fail, guard } from '@/lib/response';
import { notifyChange } from '@/lib/events';
import { z } from 'zod';

const createTaskSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  description: z.string().optional().nullable(),
  status: z.enum(['Backlog', 'In Progress', 'Review', 'Done']),
  assignee: z.string().optional().nullable(),
  priority: z.enum(['low', 'med', 'high']),
  labels: z.array(z.string()).default([]),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format (YYYY-MM-DD)').optional().nullable().or(z.literal('')),
  estimate_hours: z.number().int().nonnegative().default(0),
});

export async function GET(req: NextRequest) {
  return guard(async () => {
    await requireAuth();
    
    const { data: tasks, error } = await supabase
      .from('tasks')
      .select('*')
      .order('position', { ascending: true });
      
    if (error) {
      return fail(500, `Failed to fetch tasks: ${error.message}`);
    }
    
    return ok(tasks);
  });
}

export async function POST(req: NextRequest) {
  return guard(async () => {
    const user = await requireAuth();
    
    // Role check: Only manager and admin can create tasks
    if (user.role !== 'admin' && user.role !== 'manager') {
      return fail(403, 'Forbidden: Only managers and admins can create tasks');
    }
    
    const body = await req.json();
    const result = createTaskSchema.safeParse(body);
    if (!result.success) {
      return fail(400, result.error.errors[0].message);
    }
    
    const input = result.data;
    
    // Enforce WIP limits: In Progress max 5, Review max 3
    if (input.status === 'In Progress' || input.status === 'Review') {
      const limit = input.status === 'In Progress' ? 5 : 3;
      const { count, error: countError } = await supabase
        .from('tasks')
        .select('*', { count: 'exact', head: true })
        .eq('status', input.status);
        
      if (countError) {
        return fail(500, `Failed to check WIP limit: ${countError.message}`);
      }
      
      if (count !== null && count >= limit) {
        return fail(409, `WIP limit exceeded for ${input.status} column (max ${limit} tasks)`);
      }
    }
    
    // Find count of tasks in target column to set position at the end
    const { count: posCount, error: posError } = await supabase
      .from('tasks')
      .select('*', { count: 'exact', head: true })
      .eq('status', input.status);
      
    if (posError) {
      return fail(500, `Failed to calculate position: ${posError.message}`);
    }
    
    const position = posCount || 0;
    
    // Generate unique ID
    const taskId = `task-${Date.now()}`;
    
    const assigneeName = input.assignee || 'Unassigned';
    
    const newTask = {
      id: taskId,
      title: input.title,
      description: input.description || null,
      status: input.status,
      assignee: assigneeName,
      priority: input.priority,
      labels: input.labels,
      due_date: input.due_date || null,
      estimate_hours: input.estimate_hours,
      position,
      has_warning: false,
      created_by: user.userId,
      completed_date: input.status === 'Done' ? new Date().toISOString().split('T')[0] : null,
    };
    
    const { data: createdTask, error: insertError } = await supabase
      .from('tasks')
      .insert(newTask)
      .select('*')
      .single();
      
    if (insertError) {
      return fail(500, `Failed to create task: ${insertError.message}`);
    }
    
    // Log creation activity
    await supabase.from('activity_log').insert({
      task_id: taskId,
      user_id: user.userId,
      action: 'created',
    });
    
    // Log assignee activity if assigned on creation
    if (assigneeName && assigneeName !== 'Unassigned') {
      await supabase.from('activity_log').insert({
        task_id: taskId,
        user_id: user.userId,
        action: 'assigned',
        from_status: 'Unassigned',
        to_status: assigneeName,
      });
    }
    
    notifyChange();
    
    return ok(createdTask);
  });
}
