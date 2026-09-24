import { http } from '@/services/http-client';
import type { LeadActivity, LeadActivityStatus, LeadActivityType } from '@/types/lead-activity';

export interface CreateLeadActivity {
  lead_id: string;
  activity_type: LeadActivityType;
  scheduled_at: string;
  comment: string;
}

export interface UpdateLeadActivity {
  scheduled_at?: string;
  comment?: string;
  result?: string;
  status?: LeadActivityStatus;
}

interface LeadActivityApiRecord {
  id: string | number;
  lead_id: string | number;
  activity_type: LeadActivityType;
  scheduled_at: string;
  comment: string | null;
  result: string | null;
  status: LeadActivityStatus;
  created_by_user_id?: string | number | null;
  created_at: string;
  updated_at: string;
}

function normalizeActivity(raw: LeadActivityApiRecord): LeadActivity {
  return {
    id: String(raw.id),
    lead_id: String(raw.lead_id),
    activity_type: raw.activity_type,
    scheduled_at: raw.scheduled_at,
    comment: raw.comment || '',
    result: raw.result || undefined,
    status: raw.status || 'planned',
    created_by_user_id: raw.created_by_user_id ? String(raw.created_by_user_id) : undefined,
    created_at: raw.created_at,
    updated_at: raw.updated_at,
  };
}

export async function getLeadActivities(leadId: string): Promise<LeadActivity[]> {
  const rows = await http.get<LeadActivityApiRecord[]>('/lead-activity', { lead_id: leadId });
  return rows.map(normalizeActivity);
}

export async function getLeadActivitiesInRange(from: string, to: string): Promise<LeadActivity[]> {
  const rows = await http.get<LeadActivityApiRecord[]>('/lead-activity', { from, to });
  return rows.map(normalizeActivity);
}

export async function createLeadActivity(activity: CreateLeadActivity): Promise<LeadActivity> {
  const row = await http.post<LeadActivityApiRecord>('/lead-activity', activity);
  return normalizeActivity(row);
}

export async function updateLeadActivity(id: string, patch: UpdateLeadActivity): Promise<LeadActivity> {
  const row = await http.patch<LeadActivityApiRecord>(`/lead-activity/${id}`, patch);
  return normalizeActivity(row);
}
