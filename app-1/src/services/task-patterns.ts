import { http, isBackendAvailable } from '@/services/http-client';
import type { KanbanColumn } from '@/types/project';
import type { TaskPriority, TaskCompletionType } from '@/types/project-tasks';

export interface TaskPattern {
  id: number;
  stage: KanbanColumn;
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
}

export type TaskPatternPayload = Omit<TaskPattern, 'id'>;

const STORAGE_KEY = 'task_patterns_cache_v1';

function readCache(): TaskPattern[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeCache(items: TaskPattern[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event('task-patterns-changed'));
  } catch {/* ignore */}
}

export const taskPatternsApi = {
  /** Synchronous read from cache (used by generateStageTasks) */
  getCached(): TaskPattern[] {
    return readCache();
  },

  getCachedByStage(stage: KanbanColumn): TaskPattern[] {
    return readCache().filter(p => p.stage === stage && p.is_active);
  },

  /** Load all patterns from backend and update cache */
  async loadAll(): Promise<TaskPattern[]> {
    if (await isBackendAvailable()) {
      try {
        const data = await http.get<TaskPattern[]>('/task-pattern');
        writeCache(data);
        return data;
      } catch (e) {
        console.warn('[taskPatternsApi.loadAll] Backend error', e);
      }
    }
    return readCache();
  },

  async create(data: TaskPatternPayload): Promise<TaskPattern> {
    if (await isBackendAvailable()) {
      try {
        const created = await http.post<TaskPattern>('/task-pattern', data);
        await this.loadAll();
        return created;
      } catch (e) {
        console.warn('[taskPatternsApi.create] Backend error', e);
      }
    }
    const local: TaskPattern = { ...data, id: Date.now() };
    writeCache([...readCache(), local]);
    return local;
  },

  async update(id: number, data: Partial<TaskPatternPayload>): Promise<TaskPattern> {
    if (await isBackendAvailable()) {
      try {
        const updated = await http.patch<TaskPattern>(`/task-pattern/${id}`, data);
        await this.loadAll();
        return updated;
      } catch (e) {
        console.warn('[taskPatternsApi.update] Backend error', e);
      }
    }
    const items = readCache().map(p => (p.id === id ? { ...p, ...data } : p));
    writeCache(items);
    return items.find(p => p.id === id) as TaskPattern;
  },

  async remove(id: number): Promise<void> {
    if (await isBackendAvailable()) {
      try {
        await http.delete(`/task-pattern/${id}`);
        await this.loadAll();
        return;
      } catch (e) {
        console.warn('[taskPatternsApi.remove] Backend error', e);
      }
    }
    writeCache(readCache().filter(p => p.id !== id));
  },
};
