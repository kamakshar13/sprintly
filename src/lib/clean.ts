import { Task } from './types';

export interface CleanResult {
  cleaned: Task[];
  issuesFixed: number;
  tasksLoaded: number;
}

// Parse three date formats: YYYY-MM-DD, DD/MM/YYYY, Month D, YYYY
function parseDate(dateStr: string | undefined): string | undefined {
  if (!dateStr) return undefined;
  
  // Try YYYY-MM-DD
  const isoMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return dateStr;
  }
  
  // Try DD/MM/YYYY
  const dmyMatch = dateStr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (dmyMatch) {
    const [, day, month, year] = dmyMatch;
    return `${year}-${month}-${day}`;
  }
  
  // Try Month D, YYYY (e.g., "June 5, 2026")
  const textMatch = dateStr.match(/^(\w+)\s+(\d+),\s+(\d{4})$/);
  if (textMatch) {
    const [, month, day, year] = textMatch;
    const months: Record<string, string> = {
      January: '01', February: '02', March: '03', April: '04',
      May: '05', June: '06', July: '07', August: '08',
      September: '09', October: '10', November: '11', December: '12'
    };
    const monthNum = months[month];
    if (monthNum) {
      const paddedDay = day.padStart(2, '0');
      return `${year}-${monthNum}-${paddedDay}`;
    }
  }
  
  return undefined;
}

// Fix assignee: null, "", "N/A", "n/a" → "Unassigned"
function fixAssignee(assignee: any): string {
  if (assignee === null || assignee === "" || assignee === "N/A" || assignee === "n/a") {
    return "Unassigned";
  }
  return assignee;
}

// Fix estimate: numeric string is valid, negative or non-numeric → 0
function fixEstimate(estimate: any): number {
  if (typeof estimate === 'number') {
    return estimate >= 0 ? estimate : 0;
  }
  if (typeof estimate === 'string') {
    const num = parseInt(estimate, 10);
    if (!isNaN(num) && num >= 0) {
      return num;
    }
  }
  return 0;
}

// Fix status: normalize case, invalid → Backlog + has_warning
function fixStatus(status: any): { status: string; has_warning: boolean } {
  if (!status || typeof status !== 'string') {
    return { status: 'Backlog', has_warning: true };
  }
  
  const normalized = status.toLowerCase();
  const validStatuses = ['backlog', 'in progress', 'review', 'done'];
  
  if (validStatuses.includes(normalized)) {
    // Normalize to proper case
    const statusMap: Record<string, string> = {
      backlog: 'Backlog',
      'in progress': 'In Progress',
      review: 'Review',
      done: 'Done'
    };
    return { status: statusMap[normalized], has_warning: false };
  }
  
  return { status: 'Backlog', has_warning: true };
}

export function cleanTasks(dirtyTasks: any[]): CleanResult {
  const lastIndexMap = new Map<string, number>();
  
  // Find the last index for each task ID
  for (let i = 0; i < dirtyTasks.length; i++) {
    if (dirtyTasks[i] && typeof dirtyTasks[i].id === 'string') {
      lastIndexMap.set(dirtyTasks[i].id, i);
    }
  }
  
  const cleaned: Task[] = [];
  let issuesFixed = 0;
  
  for (let i = 0; i < dirtyTasks.length; i++) {
    const task = dirtyTasks[i];
    if (!task || typeof task.id !== 'string') {
      continue;
    }
    
    const id = task.id;
    const lastIndex = lastIndexMap.get(id);
    
    // Skip if this is not the latest occurrence of this ID
    if (i !== lastIndex) {
      issuesFixed++;
      continue;
    }
    
    let taskIssuesFixed = 0;
    
    // Fix assignee
    const originalAssignee = task.assignee;
    const fixedAssignee = fixAssignee(task.assignee);
    if (originalAssignee !== fixedAssignee) {
      taskIssuesFixed++;
    }
    
    // Fix estimate
    const originalEstimate = task.estimate_hours;
    const fixedEstimate = fixEstimate(task.estimate_hours);
    if (originalEstimate !== fixedEstimate) {
      taskIssuesFixed++;
    }
    
    // Fix status
    const { status: fixedStatus, has_warning } = fixStatus(task.status);
    if (task.status !== fixedStatus) {
      taskIssuesFixed++;
    }
    
    // Parse date
    const fixedDueDate = parseDate(task.due_date);
    
    issuesFixed += taskIssuesFixed;
    
    cleaned.push({
      id: task.id,
      title: task.title,
      description: task.description,
      status: fixedStatus as 'Backlog' | 'In Progress' | 'Review' | 'Done',
      assignee: fixedAssignee,
      priority: task.priority || 'low',
      labels: Array.isArray(task.labels) ? task.labels : [],
      due_date: fixedDueDate,
      estimate_hours: fixedEstimate,
      completed_date: task.completed_date ? parseDate(task.completed_date) : undefined,
      position: task.position || 0,
      has_warning: has_warning || task.has_warning || false,
      created_by: task.created_by,
      created_at: task.created_at || new Date().toISOString(),
      updated_at: task.updated_at || new Date().toISOString(),
    });
  }
  
  return {
    cleaned,
    issuesFixed,
    tasksLoaded: cleaned.length,
  };
}
