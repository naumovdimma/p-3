// Ручные задачи по договорам ТО («Ежемесячные услуги»).
// Хранятся в общей таблице задач: project_id = MONTHLY_ID_OFFSET + id договора.

import type { BackendTask } from './api-records';
import { tasksApi } from '@/services/api-extended';
import { MONTHLY_ID_OFFSET } from '@/services/monthly-projects';
import { http } from '@/services/http-client';

export type MonthlyTaskPriority = 'low' | 'medium' | 'high' | 'critical';

export interface ContractTaskAssignee {
  id: number;
  name: string;
  assignee_role: string;
}

export interface MonthlyManualTask {
  id: string;
  monthly_project_id: string;
  title: string;
  description?: string;
  assignee_role: string;
  assignee_name?: string;
  assignee_employee_id?: number;
  priority: MonthlyTaskPriority;
  deadline?: string | null;
  status: 'todo' | 'in_progress' | 'done';
  created_by?: string;
  created_at?: string;
}


/** Роли-исполнители ручных задач ТО (совпадают с обычными задачами). */
export const MONTHLY_ASSIGNEE_ROLES = [
  'Менеджер',
  'Гл. менеджер',
  'Нач. админ. отдела',
  'Нач. тех. отдела',
  'Инженер',
  'Бухгалтер',
  'Гл. бухгалтер',
  'Пом. бухгалтера',
  'Снабжение',
] as const;

/** Роль-исполнитель → системные роли сотрудников (для выбора конкретного человека). */
export const ASSIGNEE_ROLE_TO_EMPLOYEE_ROLES: Record<string, string[]> = {
  'Менеджер': ['object_manager', 'head_manager'],
  'Гл. менеджер': ['head_manager'],
  'Нач. админ. отдела': ['deputy_director', 'director'],
  'Нач. тех. отдела': ['tech_director'],
  'Инженер': ['engineer'],
  'Бухгалтер': ['accountant'],
  'Гл. бухгалтер': ['chief_accountant'],
  'Пом. бухгалтера': ['accountant'],
  'Снабжение': ['supply'],
};

export const MONTHLY_PRIORITY_LABEL: Record<MonthlyTaskPriority, string> = {
  critical: 'Критический',
  high: 'Высокий',
  medium: 'Средний',
  low: 'Низкий',
};

const NAME_PREFIX = 'Исполнитель: ';

let cache: MonthlyManualTask[] = [];
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function subscribeMonthlyManualTasks(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function mapTask(t: BackendTask): MonthlyManualTask | null {
  const pid = Number(t.project_id);
  if (!Number.isFinite(pid) || pid < MONTHLY_ID_OFFSET) return null;
  const desc: string = t.description || '';
  const lines = desc.split('\n');
  const nameLine = lines.find((l: string) => l.startsWith(NAME_PREFIX));
  const body = lines
    .filter((l: string) => !l.startsWith(NAME_PREFIX))
    .join('\n')
    .trim();
  return {
    id: String(t.id),
    monthly_project_id: String(pid - MONTHLY_ID_OFFSET),
    title: t.title,
    description: body || undefined,
    assignee_role: t.assignee_role,
    assignee_name: nameLine ? nameLine.slice(NAME_PREFIX.length).trim() : undefined,
    assignee_employee_id: Number(t.assignee_employee_id) || undefined,
    priority: (t.priority || 'medium') as MonthlyTaskPriority,
    deadline: t.deadline || null,
    status: (t.status || 'todo') as MonthlyManualTask['status'],
    created_by: t.created_by || '',
    created_at: t.created_at,
  };
}


export const monthlyManualTasksApi = {
  contractAssignees: () => http.get<ContractTaskAssignee[]>('/task/contract-assignees'),

  async listForContract(contractId: string): Promise<MonthlyManualTask[]> {
    const records = await http.getAll<BackendTask>('/task', {
      project_id: MONTHLY_ID_OFFSET + Number(contractId),
    });
    return records.map(mapTask).filter((task): task is MonthlyManualTask => task !== null);
  },

  async assignFromContract(input: {
    monthly_project_id: string;
    title: string;
    description?: string;
    assignee_employee_id: number;
    deadline: string;
    priority: MonthlyTaskPriority;
  }): Promise<MonthlyManualTask> {
    const record = await http.post<BackendTask>('/task/contract', input);
    const task = mapTask(record);
    if (!task) throw new Error('В ответе отсутствует задача договора');
    cache = [task, ...cache.filter((entry) => entry.id !== task.id)];
    emit();
    return task;
  },

  async updateContractTaskStatus(id: string, status: MonthlyManualTask['status']): Promise<void> {
    await http.patch(`/task/${id}`, { status });
    cache = cache.map((task) => (task.id === id ? { ...task, status } : task));
    emit();
  },

  isLoaded: () => loaded,

  list: (): MonthlyManualTask[] => cache,

  byProject: (monthlyProjectId: string): MonthlyManualTask[] =>
    cache.filter((t) => t.monthly_project_id === String(monthlyProjectId)),

  /** Есть ли открытая критическая задача — карточка помечается как требующая внимания. */
  hasCritical: (monthlyProjectId: string): boolean =>
    cache.some(
      (t) =>
        t.monthly_project_id === String(monthlyProjectId) &&
        t.priority === 'critical' &&
        t.status !== 'done',
    ),

  async refresh(): Promise<MonthlyManualTask[]> {
    try {
      const raw = await tasksApi.getAll();
      cache = (raw || []).map(mapTask).filter(Boolean) as MonthlyManualTask[];
      loaded = true;
      emit();
    } catch (e) {
      console.warn('[monthlyManualTasks.refresh]', e);
    }
    return cache;
  },

  async create(input: {
    monthly_project_id: string;
    stage: string;
    title: string;
    description?: string;
    assignee_role: string;
    assignee_name?: string;
    priority: MonthlyTaskPriority;
    deadline?: string | null;
    created_by?: string;
  }): Promise<void> {
    const parts = [
      input.assignee_name ? `${NAME_PREFIX}${input.assignee_name}` : '',
      input.description?.trim() || '',
    ].filter(Boolean);
    const description = parts.length ? parts.join('\n') : undefined;

    const created = await tasksApi.create({
      project_id: MONTHLY_ID_OFFSET + Number(input.monthly_project_id),
      title: input.title,
      description,
      assignee_role: input.assignee_role,
      status: 'todo',
      priority: input.priority,
      deadline: input.deadline || undefined,
      stage: input.stage,
      is_manual: true,
      created_by: input.created_by,
    });
    const mapped = mapTask({
      ...created,
      project_id: MONTHLY_ID_OFFSET + Number(input.monthly_project_id),
      description,
    });
    if (mapped) {
      cache = [mapped, ...cache.filter((t) => t.id !== mapped.id)];
      emit();
    }
  },

  async setStatus(id: string, status: MonthlyManualTask['status']): Promise<void> {
    await tasksApi.update(id, { status });
    cache = cache.map((t) => (t.id === id ? { ...t, status } : t));
    emit();
  },

  async remove(id: string): Promise<void> {
    await tasksApi.delete(id);
    cache = cache.filter((t) => t.id !== id);
    emit();
  },
};
