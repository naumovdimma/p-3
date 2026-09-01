import { http, isBackendAvailable } from '@/services/http-client';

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
}

export const tasksApi = {
  async getAll(filters?: {
    project_id?: string;
    stage?: string;
    assignee_role?: string;
    status?: string;
    /** Include tasks from cancelled ordinary projects in an archive view. */
    include_closed?: 1;
  }): Promise<any[]> {
    if (await isBackendAvailable()) {
      try {
        return await http.get<any[]>('/task', filters);
      } catch (e) {
        console.warn('[tasksApi.getAll] Backend error', e);
      }
    }
    return [];
  },

  async getById(id: string): Promise<any | undefined> {
    if (await isBackendAvailable()) {
      try {
        return await http.get<any>(`/task/${id}`, { expand: 'subtasks,comments,files,project' });
      } catch (e) {
        console.warn('[tasksApi.getById] Backend error', e);
      }
    }
    return undefined;
  },

  async create(data: TaskPayload): Promise<any> {
    if (await isBackendAvailable()) {
      try {
        return await http.post<any>('/task', data);
      } catch (e) {
        console.warn('[tasksApi.create] Backend error', e);
      }
    }
    return { id: `t_${Date.now()}`, ...data, created_at: new Date().toISOString() };
  },

  async syncAuto(data: AutoTaskSyncPayload): Promise<any> {
    if (!(await isBackendAvailable())) throw new Error('Бэкенд недоступен — задача не синхронизирована');
    return http.post<any>('/task/sync-auto', data);
  },

  async update(id: string, data: Partial<TaskPayload>): Promise<any> {
    if (await isBackendAvailable()) {
      try {
        return await http.patch<any>(`/task/${id}`, data);
      } catch (e) {
        console.warn('[tasksApi.update] Backend error', e);
      }
    }
    return { id, ...data };
  },

  async delete(id: string): Promise<void> {
    if (await isBackendAvailable()) {
      try {
        await http.delete(`/task/${id}`);
        return;
      } catch (e) {
        console.warn('[tasksApi.delete] Backend error', e);
      }
    }
  },
};

export const installerAssignmentApi = {
  async request(projectId: string): Promise<any> {
    return http.post(`/project/${projectId}/request-installer`);
  },
  async assign(projectId: string, employeeId: string): Promise<any> {
    return http.post(`/project/${projectId}/assign-installer`, { employee_id: Number(employeeId) });
  },
};

// =====================================================
// Comments API
// =====================================================

export const commentsApi = {
  async getByTarget(entityType: CommentEntityType, entityId: string | number): Promise<any[]> {
    if (!(await isBackendAvailable())) throw new Error('Сервис комментариев недоступен');
    return http.get<any[]>('/comment', { entity_type: entityType, entity_id: entityId });
  },
  async getByProject(projectId: string): Promise<any[]> {
    return this.getByTarget('project', projectId);
  },

  async getByTask(taskId: string): Promise<any[]> {
    return this.getByTarget('task', taskId);
  },

  async create(data: {
    entity_type: CommentEntityType;
    entity_id: number | string;
    task_title?: string;
    author_name: string;
    author_role?: string;
    text: string;
  }): Promise<any> {
    if (!(await isBackendAvailable())) throw new Error('Сервис комментариев недоступен');
    return http.post<any>('/comment', data);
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
  async getAll(filters?: { search?: string; status?: string }): Promise<any[]> {
    if (await isBackendAvailable()) {
      try {
        return await http.get<any[]>('/lead', filters);
      } catch (e) {
        console.warn('[leadsApi.getAll] Backend error', e);
      }
    }
    return [];
  },

  async create(data: any): Promise<any> {
    if (await isBackendAvailable()) {
      try {
        return await http.post<any>('/lead', data);
      } catch (e) {
        console.warn('[leadsApi.create] Backend error', e);
      }
    }
    return { id: `l_${Date.now()}`, ...data, created_at: new Date().toISOString() };
  },

  async update(id: string, data: any): Promise<any> {
    if (await isBackendAvailable()) {
      try {
        return await http.patch<any>(`/lead/${id}`, data);
      } catch (e) {
        console.warn('[leadsApi.update] Backend error', e);
      }
    }
    return { id, ...data };
  },
};

// =====================================================
// Contact search API
// =====================================================

export const contactsApi = {
  async search(query: string): Promise<any[]> {
    if (query.length < 2) return [];
    if (await isBackendAvailable()) {
      try {
        return await http.get<any[]>('/contact/search', { q: query });
      } catch (e) {
        console.warn('[contactsApi.search] Backend error', e);
      }
    }
    return [];
  },
};
