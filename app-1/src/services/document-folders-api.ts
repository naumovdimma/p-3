import { http, isBackendAvailable } from '@/services/http-client';

export interface DocumentFolderRecord {
  id: string | number;
  name: string;
}

export const documentFoldersApi = {
  async getByProject(projectId: string): Promise<DocumentFolderRecord[]> {
    if (!(await isBackendAvailable())) return [];
    return http.get('/document-folder', { project_id: projectId });
  },

  async create(projectId: string, name: string): Promise<DocumentFolderRecord> {
    if (!(await isBackendAvailable())) throw new Error('Бэкенд недоступен');
    return http.post('/document-folder', { project_id: projectId, name });
  },

  async moveFile(fileId: string, folderId: string | null): Promise<void> {
    if (!(await isBackendAvailable())) throw new Error('Бэкенд недоступен');
    await http.post(`/file/${fileId}/move`, { folder_id: folderId });
  },

  async delete(folderId: string): Promise<void> {
    if (!(await isBackendAvailable())) throw new Error('Бэкенд недоступен');
    await http.delete(`/document-folder/${folderId}`);
  },
};
