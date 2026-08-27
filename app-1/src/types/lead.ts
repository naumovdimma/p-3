export type LeadChannel = 'email' | 'phone' | 'whatsapp' | 'telegram' | 'website_form';
export type LeadStatus = 'new' | 'in_progress' | 'converted' | 'rejected';

/** Направление работ (квалификация лида) */
export type LeadWorkDirection =
  | 'oso_rso'
  | 'sps'
  | 'soue'
  | 'rspi'
  | 'channels'
  | 'maintenance'
  | 'other';

/** Итог квалификации клиента */
export type LeadQualification = 'not_qualified' | 'qualified' | 'unqualified';

export interface Lead {
  id: string;
  request_number: string;
  client_name: string;
  client_phone?: string;
  client_email?: string;
  client_address?: string;
  client_inn?: string;
  client_comment?: string;
  channel: LeadChannel;
  agent?: string;
  is_agent?: boolean;
  agent_user_id?: number;
  status: LeadStatus;
  assigned_manager_id?: string;
  assigned_manager_name?: string;
  project_id?: string; // linked project after conversion
  /** ── Квалификация (процесс 1.1) ── */
  work_direction?: LeadWorkDirection;
  budget_amount?: number;
  /** Желаемый срок выполнения работ */
  target_deadline?: string;
  /** Нужно ли бесплатное обследование объекта */
  needs_survey?: boolean;
  qualification?: LeadQualification;
  qualification_note?: string;
  created_at: string;
  updated_at: string;
}

export const WORK_DIRECTION_LABELS: Record<LeadWorkDirection, string> = {
  oso_rso: 'Сопряжение ОСО с РСО',
  sps: 'СПС (пожарная сигнализация)',
  soue: 'СОУЭ (оповещение)',
  rspi: 'РСПИ',
  channels: 'Каналы связи',
  maintenance: 'Техническое обслуживание',
  other: 'Другое',
};

export const QUALIFICATION_LABELS: Record<LeadQualification, string> = {
  not_qualified: 'Не квалифицирован',
  qualified: 'Квалифицирован',
  unqualified: 'Не целевой',
};


export const CHANNEL_LABELS: Record<LeadChannel, string> = {
  email: 'Почта',
  phone: 'Звонок',
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  website_form: 'Форма на сайте',
};

export const STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'Новый',
  in_progress: 'В работе',
  converted: 'Сконвертирован',
  rejected: 'Отклонён',
};
