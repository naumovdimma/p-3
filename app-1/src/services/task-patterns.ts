import { http } from '@/services/http-client';
import type { KanbanColumn } from '@/types/project';
import type { TaskPriority, TaskCompletionType } from '@/types/project-tasks';
import {
  BUILTIN_TASKS,
  builtinPatternId,
  type BuiltinTaskDef,
} from '@/services/builtin-task-catalog';

export interface TaskPattern {
  id: number;
  /** KanbanColumn для проектов или `monthly:<status>` для ежемесячных услуг */
  stage: string;
  title: string;
  description?: string | null;
  assignee_role: string;
  priority: TaskPriority;
  days_offset?: number | null;
  blocking: boolean;
  completion_type: TaskCompletionType;
  condition_field?: string | null;
  condition_value?: string | null;
  sort_order: number;
  is_active: boolean;
  /** Заполнен, если паттерн описывает задачу, зашитую в коде (только просмотр) */
  builtin_id?: string | null;
  /** id задачи в коде дополняется динамическим суффиксом */
  dynamic?: boolean;
}

export type TaskPatternPayload = Omit<TaskPattern, 'id'>;

let customPatterns: TaskPattern[] = [];
function builtinToPattern(def: BuiltinTaskDef): TaskPattern {
  return {
    id: builtinPatternId(def.builtin_id, def.stage),
    stage: def.stage,
    title: def.title,
    description: def.description ?? null,
    assignee_role: def.assignee_role,
    priority: def.priority,
    days_offset: null,
    blocking: def.blocking,
    completion_type: def.completion_type,
    condition_field: null,
    condition_value: null,
    sort_order: def.sort_order,
    is_active: true,
    builtin_id: def.builtin_id,
    dynamic: def.dynamic,
  };
}

/** Встроенные задачи как паттерны (с применёнными пользовательскими правками) */
function builtinPatterns(): TaskPattern[] {
  return BUILTIN_TASKS.map(builtinToPattern);
}

const patternKey = (stage: string, title: string) => `${stage}|${title.trim().toLocaleLowerCase()}`;

export const isBuiltinPattern = (p: TaskPattern) => !!p.builtin_id;

/** Паттерны задач ежемесячных услуг храним в той же таблице с префиксом стадии */
export const MONTHLY_STAGE_PREFIX = 'monthly:';

export const isMonthlyPatternStage = (stage: string) => stage.startsWith(MONTHLY_STAGE_PREFIX);
export const toMonthlyPatternStage = (status: string) => `${MONTHLY_STAGE_PREFIX}${status}`;
export const fromMonthlyPatternStage = (stage: string) => stage.slice(MONTHLY_STAGE_PREFIX.length);

export const taskPatternsApi = {
  /** Полный список из единого каталога системных задач и пользовательских паттернов. */
  getCached(): TaskPattern[] {
    const builtins = builtinPatterns();
    const builtinKeys = new Set(builtins.map(p => patternKey(p.stage, p.title)));
    const custom = customPatterns.filter(p => !builtinKeys.has(patternKey(p.stage, p.title)));
    return [...builtins, ...custom];
  },

  getCachedByStage(stage: KanbanColumn): TaskPattern[] {
    return this.getCached().filter(p => p.stage === stage && p.is_active);
  },

  /** Активные системные задачи этапа — единый источник для экранов проекта и справочника. */
  getSystemTasksByStage(stage: KanbanColumn): TaskPattern[] {
    return this.getCachedByStage(stage)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  },

  /** Паттерны проектов (без паттернов ежемесячных услуг) */
  getProjectPatterns(): TaskPattern[] {
    return this.getCached()
      .filter(p => !isMonthlyPatternStage(p.stage))
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  },

  /** Паттерны ежемесячных услуг */
  getMonthlyPatterns(): TaskPattern[] {
    return this.getCached()
      .filter(p => isMonthlyPatternStage(p.stage))
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  },

  getCachedByMonthlyStatus(status: string): TaskPattern[] {
    const key = toMonthlyPatternStage(status);
    return this.getCached().filter(p => p.stage === key && p.is_active);
  },

  /** Настройка встроенной задачи для этапа (или undefined, если правок нет) */
  getBuiltinPattern(stage: string, builtinId: string): TaskPattern | undefined {
    const def = BUILTIN_TASKS.find(d => d.stage === stage && d.builtin_id === builtinId);
    if (!def) return undefined;
    return builtinToPattern(def);
  },

  /** Пользовательские (не встроенные) паттерны этапа */
  getCustomByStage(stage: string): TaskPattern[] {
    return customPatterns.filter(p => p.stage === stage);
  },

  /** Load all patterns from backend and update cache */
  async loadAll(): Promise<TaskPattern[]> {
    const loaded = await http.get<TaskPattern[]>('/task-pattern');
    customPatterns = loaded.filter(p => !isBuiltinPattern(p));
    return this.getCached();
  },

  async create(data: TaskPatternPayload): Promise<TaskPattern> {
    const duplicate = this.getCached().some(p => patternKey(p.stage, p.title) === patternKey(data.stage, data.title));
    if (duplicate) throw new Error('Паттерн с таким названием уже существует на этом этапе');
    const created = await http.post<TaskPattern>('/task-pattern', data);
    customPatterns = [...customPatterns, created];
    return created;
  },

  async update(id: number, data: Partial<TaskPatternPayload>): Promise<TaskPattern> {
    if (id < 0) {
      throw new Error('Системные задачи доступны только для просмотра');
    }
    const current = customPatterns.find(p => p.id === id);
    if (current && data.title) {
      const duplicate = this.getCached().some(p => p.id !== id && patternKey(p.stage, p.title) === patternKey(data.stage ?? current.stage, data.title!));
      if (duplicate) throw new Error('Паттерн с таким названием уже существует на этом этапе');
    }
    const updated = await http.patch<TaskPattern>(`/task-pattern/${id}`, data);
    customPatterns = customPatterns.map(p => p.id === id ? updated : p);
    return updated;
  },

  /** Для встроенных задач — сброс правок к значениям по умолчанию */
  async remove(id: number): Promise<void> {
    if (id < 0) {
      throw new Error('Системные задачи доступны только для просмотра');
    }
    await http.delete(`/task-pattern/${id}`);
    customPatterns = customPatterns.filter(p => p.id !== id);
  },
};

/**
 * Применяет настройки паттернов к задачам, зашитым в коде.
 * Возвращает изменённый список: скрывает отключённые, подменяет
 * название / исполнителя / приоритет / блокировку / дедлайн.
 */
export function applyBuiltinPatternSettings<T extends {
  id: string;
  title: string;
  description?: string;
  assignee_role?: string;
  assignee?: string;
  priority?: TaskPriority;
  blocking?: boolean;
  deadline?: string;
  hint?: string;
}>(tasks: T[], stage: string): T[] {
  const defs = BUILTIN_TASKS.filter(d => d.stage === stage);
  if (defs.length === 0) return tasks;
  const out: T[] = [];
  for (const t of tasks) {
    const def = defs.find(d => (d.dynamic ? t.id.startsWith(d.builtin_id) : t.id === d.builtin_id));
    if (!def) { out.push(t); continue; }
    const p = taskPatternsApi.getBuiltinPattern(def.stage, def.builtin_id)!;
    if (!p.is_active) continue;
    const patched: T = { ...t, title: p.title };
    if ('assignee_role' in t) (patched as { assignee_role?: string }).assignee_role = p.assignee_role;
    if ('assignee' in t) (patched as { assignee?: string }).assignee = p.assignee_role;
    if (p.description) {
      (patched as { description?: string }).description = p.description;
      (patched as { hint?: string }).hint = t.hint || p.description;
    }
    if (p.priority) (patched as { priority?: TaskPriority }).priority = p.priority;
    (patched as { blocking?: boolean }).blocking = p.blocking;
    if (p.days_offset != null && 'deadline' in t) {
      const d = new Date();
      d.setDate(d.getDate() + p.days_offset);
      (patched as { deadline?: string }).deadline = d.toISOString().slice(0, 10);
    }
    out.push(patched);
  }
  return out;
}
