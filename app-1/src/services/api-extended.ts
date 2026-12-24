import { http, isBackendAvailable } from '@/services/http-client';
import type { BackendLead, BackendComment, BackendTask, BackendContact } from './api-records';

// =====================================================
// Tasks API
// =====================================================

export interface TaskPayload {
  project_id: number | string;
  parent_id?: number | string | null;
  title: string;
  description?: string;
  assignee_role: string;
  status?: string;
  priority?: string;
  deadline?: string | null;
  stage: string;
  is_manual?: boolean;
  created_by?: string;
}

export interface AutoTaskSyncPayload {
  project_id: number | string;
  title: string;
  description?: string;
  assignee_role: string;
  status?: string;
  priority?: string;
  deadline?: string | null;
  stage: string;
  system_key?: string;
}

export const tasksApi = {
  async getAll(filters?: {
    project_id?: string;
    stage?: string;
    assignee_role?: string;
    status?: string;
    /** Include tasks from cancelled ordinary projects in an archive view. */
    include_closed?: 1;
  }): Promise<BackendTask[]> {
    if (await isBackendAvailable()) {
      try {
        return await http.getAll<BackendTask>('/task', filters);
      } catch (e) {
        console.warn('[tasksApi.getAll] Backend error', e);
      }
    }
    return [];
  },

  async getById(id: string): Promise<BackendTask | undefined> {
    if (await isBackendAvailable()) {
      try {
        return await http.get<BackendTask>(`/task/${id}`, { expand: 'subtasks,comments,files,project' });
      } catch (e) {
        console.warn('[tasksApi.getById] Backend error', e);
      }
    }
    return undefined;
  },

  async create(data: TaskPayload): Promise<BackendTask> {
    return http.post<BackendTask>('/task', data);
  },

  async syncAuto(data: AutoTaskSyncPayload): Promise<BackendTask> {
    if (!(await isBackendAvailable())) throw new Error('Бэкенд недоступен — задача не синхронизирована');
    return http.post<BackendTask>('/task/sync-auto', data);
  },

  async update(id: string, data: Partial<TaskPayload>): Promise<BackendTask> {
    return http.patch<BackendTask>(`/task/${id}`, data);
  },

  async delete(id: string): Promise<void> {
    await http.delete(`/task/${id}`);
  },
};

export const installerAssignmentApi = {
  async request(projectId: string): Promise<unknown> {
    return http.post(`/project/${projectId}/request-installer`);
  },
  async assign(projectId: string, employeeId: string): Promise<{ employee_id: number; employee_name: string }> {
    return http.post(`/project/${projectId}/assign-installer`, { employee_id: Number(employeeId) });
  },
};

// =====================================================
// Comments API
// =====================================================

export const commentsApi = {
  async getByTarget(entityType: CommentEntityType, entityId: string | number): Promise<BackendComment[]> {
    if (!(await isBackendAvailable())) throw new Error('Сервис комментариев недоступен');
    return http.getAll<BackendComment>('/comment', { entity_type: entityType, entity_id: entityId });
  },
  async getByProject(projectId: string): Promise<BackendComment[]> {
    return this.getByTarget('project', projectId);
  },

  async getByTask(taskId: string): Promise<BackendComment[]> {
    return this.getByTarget('task', taskId);
  },

  async create(data: {
    entity_type: CommentEntityType;
    entity_id: number | string;
    task_title?: string;
    author_name: string;
    author_role?: string;
    text: string;
  }): Promise<BackendComment> {
    if (!(await isBackendAvailable())) throw new Error('Сервис комментариев недоступен');
    return http.post<BackendComment>('/comment', data);
  },

  /** Batch counts: GET /comment/counts?project_ids=1,2,3 → { "1": 4, ... } */
  async getCounts(projectIds: string[]): Promise<Record<string, number>> {
    if (projectIds.length === 0) return {};
    if (await isBackendAvailable()) {
      try {
        return await http.get<Record<string, number>>('/comment/counts', {
          project_ids: projectIds.join(','),
        });
      } catch (e) {
        console.warn('[commentsApi.getCounts] Backend error, falling back', e);
      }
    }
    // Fallback: fetch individually
    const counts: Record<string, number> = {};
    await Promise.all(
      projectIds.map(id =>
        this.getByProject(id)
          .then(c => { counts[id] = c.length; })
          .catch(() => { counts[id] = 0; })
      )
    );
    return counts;
  },
};

export type CommentEntityType = 'project' | 'task' | 'lead' | 'monthly_project' | 'object_passport';

// =====================================================
// Leads API
// =====================================================

export const leadsApi = {
  async getAll(filters?: { search?: string; status?: string }): Promise<BackendLead[]> {
    if (await isBackendAvailable()) {
      try {
        return await http.getAll<BackendLead>('/lead', filters);
      } catch (e) {
        console.warn('[leadsApi.getAll] Backend error', e);
      }
    }
    return [];
  },

  async create(data: Partial<BackendLead>): Promise<BackendLead> {
    return http.post<BackendLead>('/lead', data);
  },

  async update(id: string, data: Partial<BackendLead>): Promise<BackendLead> {
    return http.patch<BackendLead>(`/lead/${id}`, data);
  },
};

// =====================================================
// Contact search API
// =====================================================

export const contactsApi = {
  async search(query: string): Promise<BackendContact[]> {
    if (query.length < 2) return [];
    if (await isBackendAvailable()) {
      try {
        return await http.get<BackendContact[]>('/contact/search', { q: query });
      } catch (e) {
        console.warn('[contactsApi.search] Backend error', e);
      }
    }
    return [];
  },
};
