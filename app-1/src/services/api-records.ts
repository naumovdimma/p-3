import type { Lead } from '@/types/lead';
import type { ObjectPassport } from '@/types/object-passport';
import type { Employee, EmployeeRole, KanbanColumn, Project, ProjectAssignees, TimelineEntry } from '@/types/project';
import type { TaskStatus } from '@/types/project-tasks';

// Yii returns numeric IDs. Imported data and old responses may contain strings.
type Id = string | number;

export type BackendEmployee = Omit<Employee, 'id' | 'job_functions' | 'is_active'> & {
  id: Id;
  primary_role?: EmployeeRole;
  job_functions?: EmployeeRole[] | string;
  is_active?: boolean | number | string;
};

export interface BackendAssignment {
  id: Id;
  role_slot: keyof ProjectAssignees;
  employee_id: Id;
  employee?: BackendEmployee;
}

export type BackendProject = Partial<Omit<Project, 'id' | 'assignees' | 'sites' | 'lead_id' | 'object_id'>> & {
  id: Id;
  lead_id?: Id;
  object_id?: Id;
  sites?: Project['sites'] | string;
  stageData?: { stage: string; data: unknown }[];
  stageDeadlines?: { stage: KanbanColumn; deadline: string }[];
  assignees?: BackendAssignment[] | ProjectAssignees;
  questionnaire?: { data?: Project['sales']['questionnaire_data'] };
};

export type BackendTimeline = Omit<TimelineEntry, 'id' | 'project_id'> & {
  id: Id;
  project_id: Id;
  created_at?: string;
};

export type BackendObject = Partial<Omit<ObjectPassport, 'id'>> & {
  id: Id;
  responsibleEngineer?: ObjectPassport['responsible_engineer'];
};

export interface BackendFile {
  id: Id;
  category?: string;
  path: string;
  url?: string;
  original_name: string;
  name?: string;
  size: number;
  mime_type?: string;
  created_at: string;
  updated_at?: string;
}

export interface BackendComment {
  id: Id;
  author_name: string;
  author_role?: string;
  task_id?: Id;
  task_title?: string;
  text: string;
  created_at: string;
  updated_at?: string;
}

export interface BackendTask {
  id: Id;
  project_id: Id;
  title: string;
  description?: string;
  stage: string;
  assignee_employee_id?: Id;
  assignee_role: string;
  priority: string;
  status: TaskStatus;
  is_manual: boolean;
  deadline?: string | null;
  created_at: string;
  created_by?: string;
  updated_at?: string;
  files?: BackendFile[];
}

export type BackendContact = Partial<Pick<Lead, 'client_name' | 'client_phone' | 'client_email' | 'client_address' |
  'client_inn' | 'client_bik' | 'client_account'>> & {
  id: Id;
  name?: string;
  phone?: string;
  address?: string;
  email?: string;
  inn?: string;
  bik?: string;
  account?: string;
  source: string;
};

export type BackendLead = Partial<Omit<Lead, 'id' | 'project_id' | 'object_id' | 'budget_amount' | 'work_directions'>> &
  BackendContact & {
    project_id?: Id;
    object_id?: Id;
    budget_amount?: string | number;
    work_directions?: string | string[];
    comment?: string;
  };
