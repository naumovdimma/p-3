import type {
  Project, Employee, DocumentTemplate, UploadedFile,
  KanbanColumn, EmployeeRole, TimelineEntry, StageDeadlines,
  ProjectAssignees,
} from '@/types/project';
import type { BackendAssignment, BackendEmployee, BackendFile, BackendProject, BackendTask, BackendTimeline } from './api-records';
import { http, isBackendAvailable } from '@/services/http-client';
import { COMMERCIAL_PROPOSAL_TEMPLATE } from '@/services/document-templates';
import { normalizeSystemKeys } from '@/lib/system-catalog';

// =====================================================
// Stage defaults (used when no backend data)
// =====================================================

const defaultProcurementSteps = () => ({
  direct_offer_sent: false, direct_tz_agreed: false, direct_signed: false,
  portal_tz_agreed: false, portal_ks_done: false, portal_offers_signed: false, portal_agreed: false, portal_signed: false,
  auction_tz_agreed: false, auction_registration_done: false, auction_special_account: false,
  auction_bid_submitted: false, auction_bidding_done: false, auction_agreed: false,
  auction_contract_secured: false, auction_signed: false,
});

const defaultSales = () => ({
  ...defaultProcurementSteps(),
  leads_source: 'phone' as const,
  questionnaire_filled: false,
  cp_status: 'none' as const,
  cp_generated: false,
  contract_status: 'none' as const,
  contract_file_uploaded: false,
  legal_checked: false,
  advance_paid: false,
  installer_requested: false,
  survey_requested: false,
  installer_crew_document_ready: false,
  installer_crew_document_sent: false,
  payment_type: 'none' as const,
  has_advance: false,
  advance_payment_confirmed: false,
  required_next_stage_docs: [] as string[],
  contract_generated: false,
});

const defaultSupply = () => ({
  equipment_list: [],
  supplier_requests: [],
  supplier_invoices_uploaded: false,
  equipment_ready: false,
  logistics_assignee_id: '',
});

const defaultImplementation = () => ({
  equipment_reserved: false, isp_status: 'inactive' as const, sim_activated: false,
  installation_photos: [] as string[], bti_drawing_uploaded: false, video_fixation_link: '',
  installation_date: '', installation_assignee_id: '', delivery_assignee_id: '',
  ip_address: '', installation_act_uploaded: false,
  site_confirmed: false, channel_type: 'internet' as const, sim_number: '',
  supervisor_status: 'pending' as const, supervisor_remarks: '',
  is_construction: false, our_project: true, bti_plan_file: false, mounting_complete: false, project_docs_ready: false,
  rso_application: false, rso_tu_copy: false, rso_mounting_acts: false, rso_equipment_passports: false,
  rso_maintenance_contract: false, rso_channel_contract: false, rso_bti_plans: false,
  rso_equipment_location: false, rso_project_docs: false, rso_status: 'none' as const,
  channel_activation_file: false, channel_activation_email_sent: false,
  rspi_application: false, rspi_mounting_acts: false, rspi_contractor_license: false,
  rspi_maintenance_contract: false, rspi_maintenance_license: false, rspi_fire_alarm_contract: false,
  rspi_fire_alarm_license: false, rspi_bti_plans: false, rspi_equipment_location: false,
  rspi_project_docs: false, rspi_channel_contract: false, rspi_status: 'none' as const,
  maintenance_prep_contract: false,
  s112_visit_date: '', s112_visit_amount: 0, s112_visit_paid: false, s112_visit_act_uploaded: false,
  rso_resubmit_count: 0, rso_remark: '', rspi_resubmit_count: 0, rspi_remark: '',
});

const defaultProduction = () => ({
  uploaded_docs: {} as Record<string, boolean>,
  uploaded_application_docs: {} as Record<string, boolean>,
  external_tasks: [],
  welcome_letter_sent: false, registered_in_1c: false, materials_reserved: false,
  invoice_forms_filled: false, application_docs_ready: false, tu_tt_application_filled: false,
  designer_assignee_id: '', designer_assignee_name: '', design_task_created: false,
  cable_journal_uploaded: false, executive_scheme_uploaded: false, executive_scheme_corrected: false,
  pnr_checklist: [], pnr_completed: false,
});

const defaultApplications = () => ({
  channel_org_file: false, channel_org_email_sent: false, channel_org_approved: false,
  channel_disconnect_file: false, channel_disconnect_email_sent: false, channel_disconnect_approved: false,
  tu_application_file: false, tu_proxy_checked: false, tu_ownership_file: false, tu_status: 'none' as const,
  tt_application_file: false, tt_proxy_checked: false, tt_ownership_file: false, tt_status: 'none' as const,
});

const defaultHandover = () => ({
  application_number: '',
  submission_112_status: 'not_submitted' as const, submission_112_date: '',
  submission_112_step: 'submitted' as const,
  signal_act_uploaded: false,
  doc_monitoring_contract: false, doc_monitoring_contract_original: false,
  doc_maintenance_contract: false, doc_maintenance_contract_original: false,
  doc_pnr_acts: false, doc_pnr_acts_original: false,
  documents_storage_location: '',
  signal_confirmed: false, client_present: false,
  handover_media: [] as string[], closing_documents_signed: false, final_act_generated: false,
  final_payment_received: false, communication_first_payment: 0,
  acceptance_act: false, executive_drawing: false, closing_accounting_docs: false,
  cover_letter: false, ai_drawing_generated: false,
  accounting_closing_docs: false, invoices_and_acts: false, is_monthly_service: false,
});

const defaultMaintenance = () => ({
  maintenance_engineer_id: '', monthly_billing_active: false, logs: [],
  status: 'active' as const, contract_type: 'paid' as const, monitoring_connection: 'online' as const,
  last_service_date: '', next_service_date: '',
  monthly_fee: 0, communication_fee: 0, communication_payer: 'client' as const,
  payment_history: [],
  service_requests: [],
});

const defaultAftercare = () => ({
  offer_maintenance: false,
  offer_monitoring: false,
  offer_channels: false,
  offer_upgrade: false,
  upsell_status: 'pending' as const,
  claims: [],
});

// Stage key mapping
const STAGE_KEYS = ['sales', 'supply', 'implementation', 'production', 'applications', 'handover', 'maintenance', 'aftercare'] as const;
type StageKey = typeof STAGE_KEYS[number];

/** Этапы, для которых в карточке проекта можно задать дедлайн. */
export const DEADLINE_STAGES: KanbanColumn[] = [
  'incoming', 'sales_quiz', 'cp_approval', 'supply', 'installation',
  'mounting', 'commissioning', 'handover_112', 'documents', 'maintenance',
];

function toBackendDate(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const isoLike = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoLike) return isoLike[1];
  }

  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// =====================================================
// Transform backend → frontend Project
// =====================================================

export function backendToProject(raw: BackendProject): Project {
  // Parse stage data from expanded relation
  const stageDataMap: Partial<Pick<Project, StageKey> & { questionnaire: Project['sales']['questionnaire_data'] }> = {};
  if (Array.isArray(raw.stageData)) {
    for (const sd of raw.stageData) {
      if (sd.stage === 'questionnaire' || STAGE_KEYS.includes(sd.stage as StageKey)) {
        Object.assign(stageDataMap, { [sd.stage]: sd.data || {} });
      }
    }
  }

  // Parse assignees from expanded relation
  const assignees: ProjectAssignees = {};
  if (Array.isArray(raw.assignees)) {
    for (const a of raw.assignees) {
      const emp = a.employee || ('name' in a ? a as BackendAssignment & BackendEmployee : undefined);
      if (a.role_slot && emp) {
        assignees[a.role_slot] = {
          id: String(emp.id),
          name: emp.name || '',
          role: emp.role || emp.primary_role || a.role_slot,
          email: emp.email || '',
          phone: emp.phone || '',
          avatar: emp.avatar,
        };
      }
    }
  } else if (raw.assignees && typeof raw.assignees === 'object' && !Array.isArray(raw.assignees)) {
    Object.assign(assignees, raw.assignees);
  }

  // Parse stage deadlines
  const stageDeadlines: StageDeadlines = {};
  if (Array.isArray(raw.stageDeadlines)) {
    for (const sd of raw.stageDeadlines) {
      stageDeadlines[sd.stage as KanbanColumn] = sd.deadline;
    }
  }

  // Parse questionnaire
  const questionnaireData = raw.questionnaire?.data || stageDataMap.questionnaire || undefined;

  // Build sales with questionnaire merged
  const salesData: Project['sales'] = { ...defaultSales(), ...stageDataMap.sales };
  if (questionnaireData) {
    salesData.questionnaire_filled = true;
    salesData.questionnaire_data = questionnaireData;
  }

  // Parse sites (may arrive as JSON string or array)
  let sites = raw.sites;
  if (typeof sites === 'string' && sites) {
    try { sites = JSON.parse(sites); } catch { sites = undefined; }
  }
  if (!Array.isArray(sites)) sites = undefined;

  return {
    id: String(raw.id),
    lead_id: raw.lead_id != null ? String(raw.lead_id) : undefined,
    request_number: raw.request_number || '',
    title: raw.title || '',
    client_name: raw.client_name || '',
    client_phone: raw.client_phone || undefined,
    client_email: raw.client_email || undefined,
    client_inn: raw.client_inn || undefined,
    client_bik: raw.client_bik || undefined,
    client_account: raw.client_account || undefined,
    client_comment: raw.client_comment || undefined,
    lead_channel: raw.lead_channel || 'phone',
    address: raw.address || '',
    sites,
    object_id: raw.object_id != null ? String(raw.object_id) : undefined,
    project_folder_url: raw.project_folder_url || undefined,
    priority: raw.priority || 'medium',
    column: raw.column || 'incoming',
    created_at: raw.created_at || '',
    updated_at: raw.updated_at || '',
    deadline: raw.deadline || undefined,
    stage_deadlines: stageDeadlines,
    assignees,
    sales: salesData,
    supply: { ...defaultSupply(), ...stageDataMap.supply },
    production: { ...defaultProduction(), ...stageDataMap.production },
    applications: { ...defaultApplications(), ...stageDataMap.applications },
    implementation: { ...defaultImplementation(), ...stageDataMap.implementation },
    handover: { ...defaultHandover(), ...stageDataMap.handover },
    maintenance: { ...defaultMaintenance(), ...stageDataMap.maintenance },
    aftercare: { ...defaultAftercare(), ...stageDataMap.aftercare },

    notes: raw.notes || '',
  };
}

// =====================================================
// API services
// =====================================================

const EXPAND = 'stageData,assignees,questionnaire,stageDeadlines';

export const projectsApi = {
  async getAll(): Promise<Project[]> {
    if (!(await isBackendAvailable())) {
      throw new Error('Сервис проектов недоступен. Проверьте подключение и повторите попытку.');
    }
    const data = await http.getAll<BackendProject>('/project', { expand: EXPAND });
    return data.map(backendToProject);
  },

  async getById(id: string): Promise<Project | undefined> {
    if (await isBackendAvailable()) {
      try {
        const data = await http.get<BackendProject>(`/project/${id}`, { expand: EXPAND });
        return backendToProject(data);
      } catch (e) {
        console.warn('[projectsApi.getById] Backend error', e);
      }
    }
    return undefined;
  },

  async updateColumn(id: string, column: KanbanColumn): Promise<Project> {
    if (await isBackendAvailable()) {
      try {
        const data = await http.patch<BackendProject>(`/project/${id}`, { column });
        return backendToProject(data);
      } catch (e) {
        console.warn('[projectsApi.updateColumn] Backend error', e);
      }
    }
    throw new Error('Backend unavailable');
  },

  /**
   * Update project fields AND stage data.
   * Flat project fields (title, client_name, column, etc.) go to PATCH /project/:id.
   * Nested stage objects (sales, supply, etc.) go to POST /project-stage-data/bulk-upsert.
   * Questionnaire data goes to POST /questionnaire/upsert.
   */
  async update(id: string, data: Partial<Project>): Promise<Project> {
    if (!(await isBackendAvailable())) throw new Error('Backend unavailable');

    const projectFields: Record<string, unknown> = {};
    const stageUpdates: Record<string, unknown> = {};
    let questionnaireUpdate: unknown = undefined;

    for (const [key, value] of Object.entries(data)) {
      if (STAGE_KEYS.includes(key as StageKey)) {
        stageUpdates[key] = value;
        // Extract questionnaire data from sales
        if (key === 'sales' && value && typeof value === 'object' && 'questionnaire_data' in value && value.questionnaire_data) {
          questionnaireUpdate = value.questionnaire_data;
        }
      } else if (key === 'assignees' || key === 'stage_deadlines') {
        // Skip — handled separately
      } else if (key === 'deadline') {
        projectFields[key] = toBackendDate(value);
      } else if (key === 'project_folder_url') {
        projectFields[key] = value ? String(value).trim() : null;
      } else {
        projectFields[key] = value;
      }
    }

    // Parallel: update project fields + stage data + questionnaire
    const promises: Promise<unknown>[] = [];

    if (Object.keys(projectFields).length > 0) {
      promises.push(http.patch(`/project/${id}`, projectFields));
    }

    if ('stage_deadlines' in data && data.stage_deadlines) {
      const deadlines = data.stage_deadlines ?? {};
      const entries = DEADLINE_STAGES.map((stage) => {
        const deadline = deadlines[stage];
        // Очищенный дедлайн удаляем на сервере, иначе после перезагрузки
        // возвращается старая просроченная дата.
        if (!deadline) {
          return http.post('/stage-deadline/clear', {
            project_id: Number(id),
            stage,
          });
        }
        return (
          http.post('/stage-deadline/upsert', {
            project_id: Number(id),
            stage,
            deadline: toBackendDate(deadline),
          })
        );
      });

      promises.push(...entries);
    }

    if (Object.keys(stageUpdates).length > 0) {
      promises.push(
        // Stage edits are patches, not replacements. The backend merges each
        // patch under a row lock so fast edits cannot overwrite one another.
        ...Object.entries(stageUpdates).map(([stage, stageData]) =>
          http.post('/project-stage-data/patch', {
            project_id: Number(id),
            stage,
            data: stageData,
          })
        )
      );
    }

    if (questionnaireUpdate) {
      promises.push(
        http.post('/questionnaire/upsert', {
          project_id: Number(id),
          data: questionnaireUpdate,
        })
      );
    }

    await Promise.all(promises);

    // Reload full project with expanded data
    const fresh = await this.getById(id);
    if (!fresh) throw new Error('Project not found after update');
    return fresh;
  },

  async create(data: Partial<Project> & { lead_id?: string | number }): Promise<Project> {
    if (!(await isBackendAvailable())) throw new Error('Backend unavailable');

    // Only fields the API actually persists. UI-only values (temporary id,
    // timestamps, expanded assignees) must not be sent with the request.
    const projectFields: Record<string, unknown> = {};
    const stageUpdates: Record<string, unknown> = {};
    const WRITABLE = new Set([
      'request_number', 'title', 'client_name', 'client_phone', 'client_email',
      'client_inn', 'client_bik', 'client_account', 'client_comment', 'lead_channel',
      'address', 'priority', 'column', 'notes', 'object_id', 'project_folder_url',
    ]);

    for (const [key, value] of Object.entries(data)) {
      if (key === 'lead_id') {
        if (value !== undefined && value !== null && value !== '') {
          projectFields.lead_id = Number(value);
        }
      } else if (STAGE_KEYS.includes(key as StageKey)) {
        stageUpdates[key] = value;
      } else if (key === 'deadline') {
        projectFields[key] = toBackendDate(value);
      } else if (key === 'sites') {
        const sites = Array.isArray(value)
          ? value.map((site) => ({
              id: String(site.id || ''),
              object_id: site.object_id ? String(site.object_id) : '',
              address: (site.address || '').trim(),
              systems: normalizeSystemKeys(site.systems),
            })).filter((site) => site.address)
          : [];
        projectFields.sites = sites;
        if (sites.length > 0) {
          projectFields.address = sites[0].address;
          projectFields.object_id = sites[0].object_id || null;
        }
      } else if (WRITABLE.has(key)) {
        projectFields[key] = value;
      }
    }

    const res = await http.post<BackendProject>('/project', projectFields);
    const projectId = res.id;

    // Save stage data if any
    if (Object.keys(stageUpdates).length > 0) {
      await http.post('/project-stage-data/bulk-upsert', {
        project_id: Number(projectId),
        stages: stageUpdates,
      });
    }

    const fresh = await this.getById(String(projectId));
    if (fresh) return fresh;
    // Проект уже создан. Если повторное чтение не удалось, возвращаем данные
    // из ответа сервера, чтобы не показывать ложную ошибку и не провоцировать
    // повторное создание дубликата.
    return backendToProject(res);
  },
};

export const employeesApi = {
  async getAll(): Promise<Employee[]> {
    if (await isBackendAvailable()) {
      try {
        const data = await http.getAll<BackendEmployee>('/employee');
        return data.map(mapEmployee);
      } catch (e) {
        console.warn('[employeesApi.getAll] Backend error', e);
      }
    }
    return [];
  },

  async getByRole(role: EmployeeRole): Promise<Employee[]> {
    const all = await this.getAll();
    // Деактивированные сотрудники остаются в истории, но не предлагаются
    // для новых назначений.
    return all.filter(e => e.role === role && e.is_active !== false);
  },

  async create(data: EmployeeDraft): Promise<Employee> {
    if (!(await isBackendAvailable())) throw new Error('Backend unavailable');
    const saved = await http.post<BackendEmployee>('/employee', employeePayload(data));
    return mapEmployee(saved);
  },

  async update(id: string, data: EmployeeDraft): Promise<Employee> {
    if (!(await isBackendAvailable())) throw new Error('Backend unavailable');
    const saved = await http.patch<BackendEmployee>(`/employee/${id}`, employeePayload(data));
    return mapEmployee(saved);
  },
};

export interface EmployeeDraft {
  name: string;
  role: EmployeeRole;
  email?: string;
  phone?: string;
  job_functions?: EmployeeRole[];
  is_active?: boolean;
}

function mapEmployee(e: BackendEmployee): Employee {
  const rawActive = e.is_active;
  const isActive = rawActive === undefined || rawActive === null
    ? true
    : (typeof rawActive === 'boolean' ? rawActive : Number(rawActive) === 1);
  let jobFunctions: EmployeeRole[] = [];
  if (Array.isArray(e.job_functions)) {
    jobFunctions = e.job_functions;
  } else if (typeof e.job_functions === 'string') {
    try {
      const parsed = JSON.parse(e.job_functions);
      jobFunctions = Array.isArray(parsed) ? parsed : [];
    } catch {
      jobFunctions = [];
    }
  }
  return {
    id: String(e.id),
    name: e.name,
    role: (e.role || e.primary_role || 'engineer') as EmployeeRole,
    position: e.position || '',
    email: e.email || '',
    phone: e.phone || '',
    avatar: e.avatar,
    is_active: isActive,
    job_functions: jobFunctions,
  };
}

function employeePayload(data: EmployeeDraft): Record<string, unknown> {
  return {
    name: data.name.trim(),
    primary_role: data.role,
    email: data.email?.trim() || null,
    phone: data.phone?.trim() || null,
    job_functions: data.job_functions ?? [],
    is_active: data.is_active ?? true,
  };
}

const mockTemplates: DocumentTemplate[] = [
  { id: COMMERCIAL_PROPOSAL_TEMPLATE.id, name: COMMERCIAL_PROPOSAL_TEMPLATE.name, type: 'cp', description: COMMERCIAL_PROPOSAL_TEMPLATE.description, placeholders: COMMERCIAL_PROPOSAL_TEMPLATE.placeholders },
  { id: 't2', name: 'Договор на обслуживание', type: 'contract', description: 'Типовой договор ТО', placeholders: ['client_name', 'address', 'contract_period', 'monthly_fee'] },
  { id: 't3', name: 'Заявка в 112', type: 'submission_112', description: 'Форма подачи в ЕДДС-112', placeholders: ['object_name', 'address', 'equipment_count', 'responsible_person'] },
  { id: 't4', name: 'Акт выполненных работ', type: 'act', description: 'Акт сдачи-приёмки', placeholders: ['client_name', 'work_description', 'completion_date'] },
];

export const documentsApi = {
  async getTemplates(): Promise<DocumentTemplate[]> {
    return [...mockTemplates];
  },
  async generateDocument(templateId: string, projectId: string): Promise<{ url: string }> {
    return { url: `/generated/${templateId}_${projectId}.pdf` };
  },
};

export const filesApi = {
  async getByProject(projectId: string): Promise<BackendFile[]> {
    if (await isBackendAvailable()) {
      try {
        return await http.getAll<BackendFile>('/file', { project_id: projectId });
      } catch (e) {
        console.warn('[filesApi.getByProject] Backend error', e);
      }
    }
    return [];
  },

  async upload(projectId: string, file: File, type: UploadedFile['type'] | string): Promise<UploadedFile> {
    if (!(await isBackendAvailable())) {
      console.error('[filesApi.upload] Backend unavailable');
      throw new Error('Бэкенд недоступен — файл не загружен');
    }
    const fd = new FormData();
    fd.append('file', file);
    fd.append('entity_type', 'project');
    fd.append('entity_id', projectId);
    fd.append('project_id', projectId);
    fd.append('category', type);
    try {
      const res = await http.upload<BackendFile>('/file', fd);
      return {
        id: String(res.id),
        project_id: projectId,
        name: res.original_name || file.name,
        type: type as UploadedFile['type'],
        url: res.path || res.url || '',
        uploaded_at: res.created_at || new Date().toISOString(),
      };
    } catch (e) {
      console.error('[filesApi.upload] Upload failed', e);
      throw e;
    }
  },

  async uploadContractPair(
    target: { entityType: 'project' | 'monthly_project'; entityId: string | number; projectId?: string | number },
    files: Array<{ blob: Blob; fileName: string; mimeType: string }>,
    requestId: string,
    requestFingerprint: string,
  ): Promise<void> {
    if (files.length !== 2
      || files.filter((file) => file.mimeType === 'application/pdf').length !== 1
      || files.filter((file) => file.mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document').length !== 1) {
      throw new Error('Для договора нужны PDF и Word');
    }
    if (!(await isBackendAvailable())) throw new Error('Бэкенд недоступен — договор не сохранён');

    const fd = new FormData();
    fd.append('request_id', requestId);
    fd.append('request_fingerprint', requestFingerprint);
    fd.append('entity_type', target.entityType);
    fd.append('entity_id', String(target.entityId));
    if (target.projectId !== undefined) fd.append('project_id', String(target.projectId));
    for (const file of files) {
      const field = file.mimeType === 'application/pdf' ? 'pdf' : 'docx';
      fd.append(field, new File([file.blob], file.fileName, { type: file.mimeType }));
    }
    await http.upload('/file/contract-pair', fd);
  },

  async uploadForTask(taskId: number, projectId: string, file: File, type: string): Promise<UploadedFile> {
    if (!(await isBackendAvailable())) throw new Error('Бэкенд недоступен — файл не загружен');
    const fd = new FormData();
    fd.append('file', file);
    fd.append('entity_type', 'task');
    fd.append('entity_id', String(taskId));
    fd.append('project_id', projectId);
    fd.append('task_id', String(taskId));
    fd.append('category', type);
    const res = await http.upload<BackendFile>('/file', fd);
    return { id: String(res.id), project_id: projectId, name: res.original_name || file.name,
      type: type as UploadedFile['type'], url: res.path || res.url || '',
      uploaded_at: res.created_at || new Date().toISOString() };
  },

  async getByTask(taskId: number): Promise<BackendFile[]> {
    if (!(await isBackendAvailable())) throw new Error('Вложения временно недоступны');
    const task = await http.get<BackendTask>(`/task/${taskId}`, { expand: 'files' });
    return task.files ?? [];
  },

  async delete(fileId: string): Promise<void> {
    if (!(await isBackendAvailable())) throw new Error('Файл не удалён. Сервер недоступен');
    await http.delete(`/file/${fileId}`);
  },

};

export const timelineApi = {
  async getByProject(projectId: string): Promise<TimelineEntry[]> {
    if (await isBackendAvailable()) {
      try {
        const data = await http.getAll<BackendTimeline>('/project-timeline', { project_id: projectId });
        return data.map(t => ({
          id: String(t.id),
          project_id: String(t.project_id),
          action: t.action,
          from_column: t.from_column,
          to_column: t.to_column,
          user_name: t.user_name || '',
          timestamp: t.created_at || t.timestamp,
        }));
      } catch (e) {
        console.warn('[timelineApi] Backend error', e);
      }
    }
    return [];
  },

  async create(entry: {
    project_id: number | string;
    action: string;
    from_column?: string;
    to_column?: string;
    user_name?: string;
  }): Promise<BackendTimeline | null> {
    if (await isBackendAvailable()) {
      try {
        return await http.post('/project-timeline', entry);
      } catch (e) {
        console.warn('[timelineApi.create] Backend error', e);
      }
    }
    return null;
  },
};

export const assigneesApi = {
  async getByProject(projectId: string): Promise<BackendAssignment[]> {
    if (await isBackendAvailable()) {
      try {
        return await http.getAll<BackendAssignment>('/project-assignee', { project_id: projectId, expand: 'employee' });
      } catch (e) {
        console.warn('[assigneesApi.getByProject] Backend error', e);
      }
    }
    return [];
  },

  async assign(projectId: string, employeeId: string, roleSlot: string): Promise<BackendAssignment | null> {
    if (await isBackendAvailable()) {
      try {
        return await http.post('/project-assignee', {
          project_id: Number(projectId),
          employee_id: Number(employeeId),
          role_slot: roleSlot,
        });
      } catch (e) {
        console.warn('[assigneesApi.assign] Backend error', e);
      }
    }
    return null;
  },

  async remove(assigneeId: string): Promise<void> {
    if (await isBackendAvailable()) {
      try {
        await http.delete(`/project-assignee/${assigneeId}`);
      } catch (e) {
        console.warn('[assigneesApi.remove] Backend error', e);
      }
    }
  },
};


export const stageDeadlinesApi = {
  async upsert(projectId: string, stage: string, deadline: string): Promise<unknown> {
    if (await isBackendAvailable()) {
      try {
        return await http.post('/stage-deadline/upsert', {
          project_id: Number(projectId),
          stage,
          deadline,
        });
      } catch (e) {
        console.warn('[stageDeadlinesApi.upsert] Backend error', e);
      }
    }
    return null;
  },
};

export const aiApi = {
  async sendMessage(project: Project, message: string): Promise<string> {
    const col = project.column;
    if (message.toLowerCase().includes('спецификац')) {
      return `На основе анкеты для объекта "${project.title}" рекомендую:\n\n• Тип проекта: ${project.sales.questionnaire_data?.project_types?.map(t => t).join(', ') || 'Не указан'}\n• Объект: ${project.sales.questionnaire_data?.object_name || project.title}\n\nДля точного расчёта заполните анкету полностью.`;
    }
    if (col === 'incoming') return `Проект "${project.title}" на этапе входящей заявки. Рекомендую назначить выезд на замер для оценки объекта.`;
    if (col === 'commissioning') return `Настройка каналов связи для "${project.title}". ${project.implementation.isp_status === 'active' ? 'Порт активен, можно проводить тест.' : 'Порт неактивен, запросите активацию у провайдера.'}`;
    if (col === 'documents') return `Этап документооборота для "${project.title}". Проверьте наличие всех оригиналов и статус финальной оплаты.`;
    return `Анализирую проект "${project.title}" на этапе "${col}"...\n\nВсё в порядке, продолжайте работу по чек-листу.`;
  },
};
