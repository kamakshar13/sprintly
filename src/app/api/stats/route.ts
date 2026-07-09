import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { ok, fail, guard } from '@/lib/response';
import { isDateInWeek } from '@/lib/dates';

export async function GET(req: NextRequest) {
  return guard(async () => {
    await requireAuth();

    const { data: tasks, error } = await supabase
      .from('tasks')
      .select('status, assignee, estimate_hours, completed_date');

    if (error) {
      return fail(500, `Failed to fetch stats: ${error.message}`);
    }

    // Tasks per status
    const tasksByStatus: Record<string, number> = {
      Backlog: 0,
      'In Progress': 0,
      Review: 0,
      Done: 0,
    };

    // Hours per assignee
    const hoursByAssignee: Record<string, number> = {};

    let completedThisWeek = 0;

    for (const task of tasks) {
      // Count by status
      if (task.status in tasksByStatus) {
        tasksByStatus[task.status]++;
      }

      // Hours by assignee
      const assignee = task.assignee || 'Unassigned';
      hoursByAssignee[assignee] = (hoursByAssignee[assignee] || 0) + (task.estimate_hours || 0);

      // Completed this week
      if (task.status === 'Done' && isDateInWeek(task.completed_date)) {
        completedThisWeek += task.estimate_hours || 0;
      }
    }

    return ok({
      tasksByStatus,
      hoursByAssignee,
      completedThisWeek,
      totalTasks: tasks.length,
    });
  });
}
