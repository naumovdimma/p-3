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
  /** Заполнен, если паттерн описывает задачу, зашитую в коде (не удаляется, только настраивается) */
  builtin_id?: string | null;
  /** id задачи в коде дополняется динамическим суффиксом */
  dynamic?: boolean;
}

export type TaskPatternPayload = Omit<TaskPattern, 'id'>;

const BUILTIN_OVERRIDES_KEY = 'task_pattern_builtin_overrides_v1';

/** Настраиваемые поля встроенной задачи */
type BuiltinOverride = Partial<
  Pick<TaskPattern, 'title' | 'description' | 'assignee_role' | 'priority' | 'days_offset' | 'blocking' | 'is_active' | 'sort_order'>
>;

function readOverrides(): Record<string, BuiltinOverride> {
  try {
    const raw = localStorage.getItem(BUILTIN_OVERRIDES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeOverrides(data: Record<string, BuiltinOverride>) {
  try {
    localStorage.setItem(BUILTIN_OVERRIDES_KEY, JSON.stringify(data));
    window.dispatchEvent(new Event('task-patterns-changed'));
  } catch {/* ignore */}
}

const overrideKey = (stage: string, builtinId: string) => `${stage}|${builtinId}`;

function builtinToPattern(def: BuiltinTaskDef, ov?: BuiltinOverride): TaskPattern {
  return {
    id: builtinPatternId(def.builtin_id, def.stage),
    stage: def.stage,
    title: ov?.title ?? def.title,
    description: ov?.description ?? def.description ?? null,
    assignee_role: ov?.assignee_role ?? def.assignee_role,
    priority: ov?.priority ?? def.priority,
    days_offset: ov?.days_offset ?? null,
    blocking: ov?.blocking ?? def.blocking,
    completion_type: def.completion_type,
    condition_field: null,
    condition_value: null,
    sort_order: ov?.sort_order ?? def.sort_order,
    is_active: ov?.is_active ?? true,
    builtin_id: def.builtin_id,
    dynamic: def.dynamic,
  };
}

/** Встроенные задачи как паттерны (с применёнными пользовательскими правками) */
function builtinPatterns(): TaskPattern[] {
  const ov = readOverrides();
  return BUILTIN_TASKS.map(def => builtinToPattern(def, ov[overrideKey(def.stage, def.builtin_id)]));
}

export const isBuiltinPattern = (p: TaskPattern) => !!p.builtin_id;

/** Паттерны задач ежемесячных услуг храним в той же таблице с префиксом стадии */
export const MONTHLY_STAGE_PREFIX = 'monthly:';

export const isMonthlyPatternStage = (stage: string) => stage.startsWith(MONTHLY_STAGE_PREFIX);
export const toMonthlyPatternStage = (status: string) => `${MONTHLY_STAGE_PREFIX}${status}`;
export const fromMonthlyPatternStage = (stage: string) => stage.slice(MONTHLY_STAGE_PREFIX.length);

export const taskPatternsApi = {
  /** Полный список: встроенные задачи + пользовательские паттерны */
  getCached(): TaskPattern[] {
    return builtinPatterns();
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
    return builtinToPattern(def, readOverrides()[overrideKey(stage, builtinId)]);
  },

  /** Пользовательские (не встроенные) активные паттерны этапа */
  getCustomByStage(stage: string): TaskPattern[] {
    return [];
  },

  /** Load all patterns from backend and update cache */
  async loadAll(): Promise<TaskPattern[]> {
    return http.get<TaskPattern[]>('/task-pattern');
  },

  async create(data: TaskPatternPayload): Promise<TaskPattern> {
    return http.post<TaskPattern>('/task-pattern', data);
  },

  async update(id: number, data: Partial<TaskPatternPayload>): Promise<TaskPattern> {
    // Встроенная задача → сохраняем оверрайд локально
    if (id < 0) {
      const def = BUILTIN_TASKS.find(d => builtinPatternId(d.builtin_id, d.stage) === id);
      if (def) {
        const all = readOverrides();
        const key = overrideKey(def.stage, def.builtin_id);
        const { title, description, assignee_role, priority, days_offset, blocking, is_active, sort_order } = data;
        all[key] = {
          ...all[key],
          ...(title !== undefined ? { title } : {}),
          ...(description !== undefined ? { description } : {}),
          ...(assignee_role !== undefined ? { assignee_role } : {}),
          ...(priority !== undefined ? { priority } : {}),
          ...(days_offset !== undefined ? { days_offset } : {}),
          ...(blocking !== undefined ? { blocking } : {}),
          ...(is_active !== undefined ? { is_active } : {}),
          ...(sort_order !== undefined ? { sort_order } : {}),
        };
        writeOverrides(all);
        return builtinToPattern(def, all[key]);
      }
    }
    return http.patch<TaskPattern>(`/task-pattern/${id}`, data);
  },

  /** Для встроенных задач — сброс правок к значениям по умолчанию */
  async remove(id: number): Promise<void> {
    if (id < 0) {
      const def = BUILTIN_TASKS.find(d => builtinPatternId(d.builtin_id, d.stage) === id);
      if (def) {
        const all = readOverrides();
        delete all[overrideKey(def.stage, def.builtin_id)];
        writeOverrides(all);
        return;
      }
    }
    await http.delete(`/task-pattern/${id}`);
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
