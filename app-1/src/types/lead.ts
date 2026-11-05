export type LeadChannel =
  | 'email'
  | 'phone'
  | 'whatsapp'
  | 'telegram'
  | 'website_form'
  | 'old_client'
  | 'manager_database'
  | 'cold_call';
export type LeadStatus =
  | 'new'
  | 'called'
  | 'survey_scheduled'
  | 'survey_done'
  | 'cp_issued'
  | 'converted'
  | 'rejected';

/** Этапы активной воронки (до конвертации/отказа) в хронологическом порядке. */
export const PIPELINE_STAGES: LeadStatus[] = [
  'new',
  'called',
  'survey_scheduled',
  'survey_done',
  'cp_issued',
  'converted',
];

/** Активные (незавершённые) этапы воронки. */
export const ACTIVE_PIPELINE_STAGES: LeadStatus[] = [
  'new',
  'called',
  'survey_scheduled',
  'survey_done',
  'cp_issued',
];

export function isActiveLeadStage(status: LeadStatus): boolean {
  return ACTIVE_PIPELINE_STAGES.includes(status);
}

/** Цветовой класс бейджа по статусу лида (едино для всего UI). */
export const LEAD_STATUS_COLORS: Record<LeadStatus, string> = {
  new: 'bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))] border-[hsl(var(--status-info)/.2)]',
  called: 'bg-[hsl(var(--status-warning-bg))] text-[hsl(var(--status-warning))] border-[hsl(var(--status-warning)/.2)]',
  survey_scheduled: 'bg-[hsl(var(--status-warning-bg))] text-[hsl(var(--status-warning))] border-[hsl(var(--status-warning)/.2)]',
  survey_done: 'bg-[hsl(var(--status-warning-bg))] text-[hsl(var(--status-warning))] border-[hsl(var(--status-warning)/.2)]',
  cp_issued: 'bg-[hsl(var(--status-warning-bg))] text-[hsl(var(--status-warning))] border-[hsl(var(--status-warning)/.2)]',
  converted: 'bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success))] border-[hsl(var(--status-success)/.2)]',
  rejected: 'bg-[hsl(var(--status-error-bg))] text-[hsl(var(--status-error))] border-[hsl(var(--status-error)/.2)]',
};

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

/** Причина отказа (для аналитики потерь) */
export type LeadRejectReason =
  | 'price'
  | 'competitor'
  | 'no_budget'
  | 'postponed'
  | 'not_target'
  | 'no_contact'
  | 'duplicate'
  | 'other';

export interface Lead {
  id: string;
  request_number: string;
  client_name: string;
  client_phone?: string;
  /** Все телефоны контактного лица; первый — основной. */
  phones?: string[];
  client_email?: string;
  /** Все email контактного лица; первый — основной. */
  emails?: string[];
  client_address?: string;
  client_inn?: string;
  client_bik?: string;
  client_account?: string;
  client_comment?: string;
  channel: LeadChannel;
  agent?: string;
  is_agent?: boolean;
  agent_user_id?: number;
  status: LeadStatus;
  assigned_manager_id?: string;
  assigned_manager_name?: string;
  project_id?: string; // linked project after conversion
  /** Прямая связь с паспортом объекта (явная привязка при квалификации). */
  object_id?: string;
  /** ── Квалификация (процесс 1.1) ── */
  work_direction?: LeadWorkDirection;
  /** Multi-select work directions; work_direction is retained for older clients. */
  work_directions?: LeadWorkDirection[];
  budget_amount?: number;
  /** Желаемый срок выполнения работ */
  target_deadline?: string;
  /** Нужно ли бесплатное обследование объекта */
  needs_survey?: boolean;
  qualification?: LeadQualification;
  qualification_note?: string;
  /** ── Причина отказа ── */
  reject_reason?: LeadRejectReason;
  reject_comment?: string;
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
  old_client: 'Наш старый клиент',
  manager_database: 'Из клиентской базы менеджера',
  cold_call: 'Холодный звонок',
};

export const STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'Новый',
  called: 'Дозвон',
  survey_scheduled: 'Обследование назначено',
  survey_done: 'Обследование проведено',
  cp_issued: 'КП выставлено',
  converted: 'Сконвертирован',
  rejected: 'Отклонён',
};

export const REJECT_REASON_LABELS: Record<LeadRejectReason, string> = {
  price: 'Дорого / не устроила цена',
  competitor: 'Ушёл к конкуренту',
  no_budget: 'Нет бюджета',
  postponed: 'Отложил на будущее',
  not_target: 'Не целевой запрос',
  no_contact: 'Не выходит на связь',
  duplicate: 'Дубль обращения',
  other: 'Другое',
};
