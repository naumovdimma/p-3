export type LeadActivityType = 'call' | 'meeting' | 'email' | 'video_call' | 'other';
export type LeadActivityStatus = 'planned' | 'completed' | 'cancelled';

export interface LeadActivity {
  id: string;
  lead_id: string;
  activity_type: LeadActivityType;
  scheduled_at: string;
  comment: string;
  result?: string;
  status: LeadActivityStatus;
  created_by_user_id?: string;
  created_at: string;
  updated_at: string;
}

export const LEAD_ACTIVITY_TYPE_LABELS: Record<LeadActivityType, string> = {
  call: 'Созвон',
  meeting: 'Встреча',
  email: 'Письмо',
  video_call: 'ВКС',
  other: 'Другое',
};

export const LEAD_ACTIVITY_STATUS_LABELS: Record<LeadActivityStatus, string> = {
  planned: 'Запланировано',
  completed: 'Выполнено',
  cancelled: 'Отменено',
};
