import { http } from '@/services/http-client';
import { resolveBackendAssetUrl } from '@/services/asset-url';
import { normalizeLegacyApuChannelData } from '@/services/maintenance-visit-form';
import type { MaintenanceVisit, MaintenanceVisitData, MaintenanceVisitFile, MaintenanceVisitStatus } from '@/types/maintenance-visit';

function parseJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'string') {
    try { return (JSON.parse(value) ?? fallback) as T; } catch { return fallback; }
  }
  return value as T;
}

type ApiRecord = Record<string, unknown>;

function isRecord(value: unknown): value is ApiRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mapFile(file: ApiRecord): MaintenanceVisitFile {
  return {
    id: String(file.id),
    original_name: typeof file.original_name === 'string' ? file.original_name : undefined,
    path: typeof file.path === 'string' ? resolveBackendAssetUrl(file.path) : undefined,
    category: typeof file.category === 'string' ? file.category : undefined,
    mime_type: typeof file.mime_type === 'string' ? file.mime_type : undefined,
    size: typeof file.size === 'number' ? file.size : undefined,
    created_at: typeof file.created_at === 'string' ? file.created_at : undefined,
  };
}

function mapVisit(raw: unknown): MaintenanceVisit {
  const record = isRecord(raw) ? raw : {};
  const fileRecords = Array.isArray(record.files) ? record.files.filter(isRecord) : [];
  return {
    id: String(record.id),
    object_id: String(record.object_id),
    object_address: typeof record.object_address === 'string' ? record.object_address : undefined,
    monthly_project_id: record.monthly_project_id == null ? null : String(record.monthly_project_id),
    engineer_employee_id: record.engineer_employee_id == null ? null : String(record.engineer_employee_id),
    engineer_name: typeof record.engineer_name === 'string' ? record.engineer_name : null,
    legacy_merged: record.legacy_merged === true,
    visit_date: typeof record.visit_date === 'string' ? record.visit_date : null,
    status: (record.status || 'draft') as MaintenanceVisitStatus,
    data: normalizeLegacyApuChannelData(parseJson<MaintenanceVisitData>(record.data, {})),
    last_changed_fields: parseJson<string[]>(record.last_changed_fields, []),
    last_saved_by_employee_id: record.last_saved_by_employee_id == null ? null : String(record.last_saved_by_employee_id),
    last_saved_by_name: typeof record.last_saved_by_name === 'string' ? record.last_saved_by_name : null,
    last_saved_at: typeof record.last_saved_at === 'string' ? record.last_saved_at : null,
    created_at: typeof record.created_at === 'string' ? record.created_at : undefined,
    updated_at: typeof record.updated_at === 'string' ? record.updated_at : undefined,
    files: fileRecords.map(mapFile),
  };
}

export const maintenanceVisitsApi = {
  async list(objectId: string): Promise<MaintenanceVisit[]> {
    const raw = await http.getAll<unknown>('/maintenance-visit', { object_id: Number(objectId) });
    return raw.map(mapVisit);
  },

  async forContract(projectId: string): Promise<MaintenanceVisit[]> {
    const raw = await http.getAll<unknown>('/maintenance-visit', { monthly_project_id: Number(projectId) });
    return raw.map(mapVisit).filter(v => v.monthly_project_id === projectId && v.visit_date);
  },

  async create(input: {
    object_id: string;
    monthly_project_id?: string | null;
    engineer_employee_id?: string | null;
    visit_date?: string;
    status?: MaintenanceVisitStatus;
    data?: MaintenanceVisitData;
  }): Promise<MaintenanceVisit> {
    const raw = await http.post<unknown>('/maintenance-visit', {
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
    const raw = await http.put<unknown>(`/maintenance-visit/${id}`, body);
    return mapVisit(raw);
  },

  async uploadFile(id: string, file: File, category: string): Promise<MaintenanceVisitFile> {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('entity_type', 'maintenance_visit');
    fd.append('entity_id', id);
    fd.append('category', category);
    const raw = await http.upload<Record<string, unknown>>('/file', fd);
    return {
      id: String(raw.id),
      original_name: typeof raw.original_name === 'string' ? raw.original_name : file.name,
      path: typeof raw.path === 'string' ? resolveBackendAssetUrl(raw.path) : undefined,
      category: typeof raw.category === 'string' ? raw.category : category,
      mime_type: typeof raw.mime_type === 'string' ? raw.mime_type : file.type,
      size: typeof raw.size === 'number' ? raw.size : file.size,
      created_at: typeof raw.created_at === 'string' ? raw.created_at : undefined,
    };
  },
};
