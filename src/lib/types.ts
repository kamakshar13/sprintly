// Database types matching Supabase schema

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'manager' | 'member';
  avatar?: string;
  created_at: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  status: 'Backlog' | 'In Progress' | 'Review' | 'Done';
  assignee?: string;
  priority: 'low' | 'med' | 'high';
  labels: string[];
  due_date?: string;
  estimate_hours: number;
  completed_date?: string;
  position: number;
  has_warning: boolean;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface Comment {
  id: string;
  task_id: string;
  user_id: string;
  text: string;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  task_id?: string;
  user_id: string;
  action: 'created' | 'moved' | 'completed' | 'reordered' | 'assigned' | 'unassigned' | 'deleted' | 'imported' | 'reset';
  from_status?: string;
  to_status?: string;
  created_at: string;
}

// API types

export interface CreateTaskInput {
  id?: string;
  title: string;
  description?: string;
  status: 'Backlog' | 'In Progress' | 'Review' | 'Done';
  assignee?: string;
  priority: 'low' | 'med' | 'high';
  labels: string[];
  due_date?: string;
  estimate_hours: number;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string;
  assignee?: string;
  priority?: 'low' | 'med' | 'high';
  labels?: string[];
  due_date?: string;
  estimate_hours?: number;
}

export interface MoveTaskInput {
  id: string;
  status: 'Backlog' | 'In Progress' | 'Review' | 'Done';
  position: number;
}

export interface SignupInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface Stats {
  tasksByStatus: Record<string, number>;
  hoursByAssignee: Record<string, number>;
  completedThisWeek: number;
}

export interface CleanResult {
  cleaned: Task[];
  issuesFixed: number;
  tasksLoaded: number;
}

// UI types

export interface Column {
  id: 'Backlog' | 'In Progress' | 'Review' | 'Done';
  title: string;
  tasks: Task[];
  count: number;
  totalHours: number;
  weekHours?: number;
}
