import type { BackendLead, BackendProject, BackendEmployee } from './api-records';
import type { Lead } from '@/types/lead';
import type { KanbanColumn, Project } from '@/types/project';
import { http, isBackendAvailable } from '@/services/http-client';
import { backendToProject } from '@/services/api';
import { contactValuesList, normalizeContactValues, normalizeEmailValue } from '@/lib/contact-values';

const managers: { id: string; name: string }[] = [];

// ── Backend-aware API ──

function backendToLead(raw: BackendLead): Lead {
  const reqNum = raw.request_number || (raw.id != null ? `LD-${String(raw.id).padStart(4, '0')}` : '');
  let workDirections: string[] = [];
  if (Array.isArray(raw.work_directions)) {
    workDirections = raw.work_directions;
  } else if (typeof raw.work_directions === 'string') {
    try {
      const parsed = JSON.parse(raw.work_directions);
      if (Array.isArray(parsed)) workDirections = parsed;
    } catch {
      workDirections = [];
    }
  }
  if (workDirections.length === 0 && raw.work_direction) workDirections = [raw.work_direction];
  const toList = (value: unknown): string[] => {
    if (Array.isArray(value)) {
      return value.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
    }
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed)
          ? parsed.filter((item): item is string => typeof item === 'string' && item.trim() !== '')
          : [];
      } catch {
        return [];
      }
    }
    return [];
  };
  const phones = contactValuesList(raw.phone || raw.client_phone, toList(raw.phones));
  const emails = normalizeContactValues(
    contactValuesList(raw.email || raw.client_email, toList(raw.emails)).map(normalizeEmailValue),
  );
  return {
    id: String(raw.id),
    request_number: reqNum,
    client_name: raw.name || raw.client_name || '',
    client_phone: phones[0] || undefined,
    phones,
    client_email: emails[0] || undefined,
    emails,
    client_address: raw.address || raw.client_address || undefined,
    client_inn: raw.inn || raw.client_inn || undefined,
    client_bik: raw.bik || raw.client_bik || undefined,
    client_account: raw.account || raw.client_account || undefined,
    client_comment: raw.comment || raw.client_comment || undefined,
    channel: raw.channel || 'phone',
    agent: raw.source || raw.agent || undefined,
    is_agent: !!raw.is_agent,
    agent_user_id: raw.agent_user_id ? Number(raw.agent_user_id) : undefined,
    status: raw.status || 'new',
    assigned_manager_id: raw.assigned_manager_id ? String(raw.assigned_manager_id) : undefined,
    assigned_manager_name: raw.assigned_manager_name || undefined,
    project_id: raw.project_id ? String(raw.project_id) : undefined,
    object_id: raw.object_id ? String(raw.object_id) : undefined,
    work_direction: raw.work_direction || undefined,
    work_directions: workDirections as Lead['work_directions'],
    budget_amount: raw.budget_amount != null && raw.budget_amount !== '' ? Number(raw.budget_amount) : undefined,
    target_deadline: raw.target_deadline || undefined,
    needs_survey: raw.needs_survey != null ? !!Number(raw.needs_survey) : undefined,
    qualification: raw.qualification || undefined,
    qualification_note: raw.qualification_note || undefined,
    reject_reason: raw.reject_reason || undefined,
    reject_comment: raw.reject_comment || undefined,

    created_at: raw.created_at ? (isNaN(Number(raw.created_at)) ? raw.created_at : new Date(Number(raw.created_at) * 1000).toISOString()) : new Date().toISOString(),
    updated_at: raw.updated_at ? (isNaN(Number(raw.updated_at)) ? raw.updated_at : new Date(Number(raw.updated_at) * 1000).toISOString()) : new Date().toISOString(),
  };
}

export async function getLeads(): Promise<Lead[]> {
  // Leads are persisted in the CRM backend. Returning the empty in-memory
  // fallback after a temporary outage made the page claim that no leads
  // existed, so let the caller show a loading/error state and retry instead.
  const data = await http.getAll<BackendLead>('/lead');
  return data.map(backendToLead);
}

// Map frontend Lead fields to backend DB columns
function leadToBackend(lead: Partial<Lead>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (lead.client_name !== undefined) payload.name = lead.client_name;
  if (lead.client_phone !== undefined) payload.phone = lead.client_phone;
  if (lead.client_email !== undefined) payload.email = normalizeEmailValue(lead.client_email);
  if (lead.phones !== undefined) payload.phones = normalizeContactValues(lead.phones);
  if (lead.emails !== undefined) payload.emails = normalizeContactValues(lead.emails.map(normalizeEmailValue));
  if (lead.client_address !== undefined) payload.address = lead.client_address;
  if (lead.client_inn !== undefined) payload.inn = lead.client_inn;
  if (lead.client_bik !== undefined) payload.bik = lead.client_bik;
  if (lead.client_account !== undefined) payload.account = lead.client_account;
  if (lead.client_comment !== undefined) payload.comment = lead.client_comment;
  if (lead.channel !== undefined) payload.channel = lead.channel;
  if (lead.agent !== undefined) payload.source = lead.agent;
  if (lead.is_agent !== undefined) payload.is_agent = lead.is_agent;
  if (lead.status !== undefined) payload.status = lead.status;
  if (lead.work_directions !== undefined) payload.work_directions = lead.work_directions;
  else if (lead.work_direction !== undefined) payload.work_directions = lead.work_direction ? [lead.work_direction] : [];
  if (lead.budget_amount !== undefined) payload.budget_amount = lead.budget_amount;
  if (lead.target_deadline !== undefined) payload.target_deadline = lead.target_deadline || null;
  if (lead.needs_survey !== undefined) payload.needs_survey = lead.needs_survey ? 1 : 0;
  if (lead.qualification !== undefined) payload.qualification = lead.qualification;
  if (lead.qualification_note !== undefined) payload.qualification_note = lead.qualification_note;
  if (lead.object_id !== undefined) payload.object_id = lead.object_id || null;
  if (lead.reject_reason !== undefined) payload.reject_reason = lead.reject_reason || null;
  if (lead.reject_comment !== undefined) payload.reject_comment = lead.reject_comment || null;

  return payload;
}

export async function createLead(lead: Partial<Lead>): Promise<Lead> {
  if (!(await isBackendAvailable())) throw new Error('Сервер недоступен');
  const res = await http.post<BackendLead>('/lead', leadToBackend(lead));
  return backendToLead(res);
}

export async function updateLead(id: string, data: Partial<Lead>): Promise<Lead> {
  if (!(await isBackendAvailable())) throw new Error('Сервер недоступен');
  const res = await http.patch<BackendLead>(`/lead/${id}`, leadToBackend(data));
  return backendToLead(res);
}

export interface LeadConversionSummary {
  /** true — создан новый проект, false — привязан существующий. */
  created: boolean;
  column?: KanbanColumn | null;
  /** Системы, фактически записанные площадке нового проекта. */
  systems?: string[];
  questionnaire_prefilled?: boolean;
  /** Направления-услуги (например, ТО), не ставшие системой. */
  service_directions?: string[];
  /** Паспорт объекта, к которому привязан проект после конвертации. */
  object?: {
    id?: number | string | null;
    address?: string;
    /** true — объект создан по данным лида, false — взят из реестра. */
    created?: boolean;
    matched?: boolean;
  };
}

export interface LeadConversionResult {
  lead: Lead;
  project: Project;
  conversion?: LeadConversionSummary;
}

/**
 * Переводит лид в проект. Без projectId создаётся новый проект из данных
 * клиента; с projectId лид привязывается к уже существующему проекту.
 */
export async function convertLead(
  leadId: string,
  projectId?: string,
  objectId?: string,
): Promise<LeadConversionResult> {
  if (!(await isBackendAvailable())) throw new Error('Сервер недоступен');
  const payload: Record<string, number> = {};
  if (projectId) payload.project_id = Number(projectId);
  if (objectId) payload.object_id = Number(objectId);
  const res = await http.post<{ lead: BackendLead; project: BackendProject; conversion?: LeadConversionSummary }>(
    `/lead/${leadId}/convert`,
    payload,
  );
  return {
    lead: backendToLead(res.lead),
    project: backendToProject(res.project),
    conversion: res.conversion,
  };
}

export async function getManagers(): Promise<{ id: string; name: string }[]> {
  if (await isBackendAvailable()) {
    try {
      const data = await http.getAll<BackendEmployee>('/employee');
      return data
        .filter((e) => e.role === 'head_manager' || e.primary_role === 'head_manager')
        .map((e) => ({ id: String(e.id), name: e.name }));
    } catch {
      // fallback
    }
  }
  return managers;
}

// ── Дедупликация ──

const digits = (v?: string) => (v || '').replace(/\D/g, '');
const normText = (v?: string) => (v || '').toLowerCase().replace(/[\s.,"«»]+/g, '');

export interface LeadDuplicate {
  lead: Lead;
  /** По каким полям совпало */
  matches: string[];
}

/**
 * Ищет уже существующие лиды того же клиента: ИНН, телефон (последние 10 цифр),
 * email или совпадение названия организации.
 */
export async function findLeadDuplicates(
  candidate: Pick<Lead, 'client_inn' | 'client_phone' | 'client_email' | 'client_name'> & { id?: string },
): Promise<LeadDuplicate[]> {
  const leads = await getLeads();
  const cInn = digits(candidate.client_inn);
  const cPhone = digits(candidate.client_phone).slice(-10);
  const cEmail = (candidate.client_email || '').trim().toLowerCase();
  const cName = normText(candidate.client_name);

  const result: LeadDuplicate[] = [];
  for (const lead of leads) {
    if (candidate.id && lead.id === candidate.id) continue;
    const matches: string[] = [];
    if (cInn && digits(lead.client_inn) === cInn) matches.push('ИНН');
    if (cPhone.length === 10 && digits(lead.client_phone).slice(-10) === cPhone) matches.push('телефон');
    if (cEmail && (lead.client_email || '').trim().toLowerCase() === cEmail) matches.push('email');
    if (cName.length > 3 && normText(lead.client_name) === cName) matches.push('название');
    if (matches.length) result.push({ lead, matches });
  }
  return result;
}
