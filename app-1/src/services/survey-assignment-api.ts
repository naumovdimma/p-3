import { http } from '@/services/http-client';

export const surveyAssignmentApi = {
  request: (projectId: string) => http.post(`/project/${projectId}/request-survey`),
  assign: (projectId: string, employeeId: string) => http.post(`/project/${projectId}/assign-survey`, { employee_id: Number(employeeId) }),
  unassign: (projectId: string) => http.post(`/project/${projectId}/unassign-survey`),
};
