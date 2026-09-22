import { http } from '@/services/http-client';
import { resolveBackendAssetUrl } from '@/services/asset-url';
import type { MaintenanceVisit, MaintenanceVisitData, MaintenanceVisitStatus } from '@/types/maintenance-visit';

function parseJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'string') {
    try { return (JSON.parse(value) ?? fallback) as T; } catch { return fallback; }
  }
  return value as T;
}

function mapVisit(raw: any): MaintenanceVisit {
  return {
    id: String(raw.id),
    object_id: String(raw.object_id),
    monthly_project_id: raw.monthly_project_id == null ? null : String(raw.monthly_project_id),
    engineer_employee_id: raw.engineer_employee_id == null ? null : String(raw.engineer_employee_id),
    visit_date: raw.visit_date || null,
    status: (raw.status || 'draft') as MaintenanceVisitStatus,
    data: parseJson<MaintenanceVisitData>(raw.data, {}),
    last_changed_fields: parseJson<string[]>(raw.last_changed_fields, []),
    last_saved_by_employee_id: raw.last_saved_by_employee_id == null ? null : String(raw.last_saved_by_employee_id),
    last_saved_at: raw.last_saved_at || null,
    created_at: raw.created_at,
    updated_at: raw.updated_at,
    files: Array.isArray(raw.files) ? raw.files.map((file: any) => ({
      ...file,
      id: String(file.id),
      path: file.path ? resolveBackendAssetUrl(file.path) : undefined,
    })) : [],
  };
}

function unwrap(raw: any): any[] {
  return Array.isArray(raw) ? raw : (raw?.items ?? []);
}

export const maintenanceVisitsApi = {
  async list(objectId: string): Promise<MaintenanceVisit[]> {
    const raw = await http.get<any>('/maintenance-visit', { object_id: Number(objectId) });
    return unwrap(raw).map(mapVisit);
  },

  async create(input: {
    object_id: string;
    monthly_project_id?: string | null;
    engineer_employee_id?: string | null;
    visit_date?: string;
    status?: MaintenanceVisitStatus;
    data?: MaintenanceVisitData;
  }): Promise<MaintenanceVisit> {
    const raw = await http.post<any>('/maintenance-visit', {
      ...input,
      object_id: Number(input.object_id),
      monthly_project_id: input.monthly_project_id ? Number(input.monthly_project_id) : null,
      engineer_employee_id: input.engineer_employee_id ? Number(input.engineer_employee_id) : null,
      data: input.data ?? {},
      last_changed_fields: [],
    });
    return mapVisit(raw);
  },

  async update(id: string, patch: Partial<MaintenanceVisit> & { data?: MaintenanceVisitData }): Promise<MaintenanceVisit> {
    const body: Record<string, unknown> = { ...patch };
    if (patch.monthly_project_id !== undefined) body.monthly_project_id = patch.monthly_project_id ? Number(patch.monthly_project_id) : null;
    if (patch.engineer_employee_id !== undefined) body.engineer_employee_id = patch.engineer_employee_id ? Number(patch.engineer_employee_id) : null;
    delete body.id;
    delete body.files;
    const raw = await http.put<any>(`/maintenance-visit/${id}`, body);
    return mapVisit(raw);
  },

  async uploadFile(id: string, file: File, category: string): Promise<any> {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('entity_type', 'maintenance_visit');
    fd.append('entity_id', id);
    fd.append('category', category);
    const raw = await http.upload<any>('/file', fd);
    return { ...raw, path: raw.path ? resolveBackendAssetUrl(raw.path) : undefined };
  },
};
