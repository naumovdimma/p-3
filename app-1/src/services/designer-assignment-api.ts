import { http, isBackendAvailable } from '@/services/http-client';

export const designerAssignmentApi = {
  async request(projectId: string): Promise<unknown> {
    return http.post(`/project/${projectId}/request-designer`);
  },
  async assign(projectId: string, employeeId: string): Promise<unknown> {
    return http.post(`/project/${projectId}/assign-designer`, { employee_id: Number(employeeId) });
  },
  async unassign(projectId: string): Promise<unknown> {
    return http.post(`/project/${projectId}/unassign-designer`);
  },
  async getFiles(projectId: string, designerId: string): Promise<unknown[]> {
    if (!(await isBackendAvailable())) return [];
    return http.get<unknown[]>('/file/project-pnr', { project_id: projectId, designer_id: designerId });
  },
};
