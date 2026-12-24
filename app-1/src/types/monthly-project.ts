// Monthly recurring services (ТО + каналы связи)
import type { QuestionnaireData, ProjectSite, CPApprovalOutcome } from './project';

export type MonthlyServiceStatus =
  | 'cp'
  | 'contract_draft'
  | 'draft'
  | 'work_start'
  // legacy aliases, normalized to 'work_start' on read
  | 'setup'
  | 'first_month'
  | 'recurring'
  | 'payment'
  | 'completed'
  // legacy alias, normalized to 'completed' on read
  | 'archived';
export type MonthlyPaymentStatus = 'paid' | 'unpaid' | 'overdue';

/** Состояние договора: действует / приостановлен / расторгнут */
export type MonthlyLifecycleState = 'active' | 'suspended' | 'terminated';

export const MONTHLY_LIFECYCLE_LABELS: Record<MonthlyLifecycleState, string> = {
  active: 'Действует',
  suspended: 'Приостановлен',
  terminated: 'Расторгнут',
};

export interface MonthlyAddress {
  id: string;
  address: string;
  /** Ссылка на паспорт объекта (реестр «Объекты») */
  object_id?: string;
  object_type?: string;
}

export interface MonthlyServices {
  apu: boolean;
  rspi: boolean;
  fire: boolean;
  channels: boolean;
}

export interface MonthlyPrimarySurvey {
  filled_at?: string;
  equipment_checked: string[];
  notes?: string;
  photos: string[];
  journal_photos: string[];
  representative?: string;
}

/** Статус объекта в рамках месячного цикла (технический контур) */
export type MonthlyObjectState = 'green' | 'yellow' | 'red';

export interface MonthlyCycleObject {
  /** id адреса проекта */
  address_id: string;
  state: MonthlyObjectState;
  /** Дата планового выезда / наряда */
  planned_date?: string;
  note?: string;
}

/** Аварийно-восстановительные работы (АВР) за период */
export interface MonthlyIncident {
  id: string;
  address_id?: string;
  /** Дата и время обращения */
  reported_at: string;
  arrived_at?: string;
  resolved_at?: string;
  /** SLA в часах: прибытие / устранение */
  sla_arrival_hours?: number;
  sla_resolve_hours?: number;
  description?: string;
  closed?: boolean;
}

export interface MonthlyCycleSurvey {
  investigation_done: boolean;
  journal_photographed: boolean;
  /** Accepted references only. The originals belong to the visit. */
  maintenance_visits?: { visit_id: string; object_id: string; file_ids: string[] }[];
  photos: string[];
  journal_photos: string[];
  comment?: string;
  submitted_at?: string;
  /** Технический контур: статусы объектов сети */
  objects?: MonthlyCycleObject[];
  /** Технический контур: журнал АВР за период */
  incidents?: MonthlyIncident[];
  /** Дебиторка: уведомление о приостановке сформировано */
  suspension_notified_at?: string;
}

/** Периодичность выставления счетов по договору ТО — всегда месяц */
export type MonthlyBillingPeriod = 'month';

export const MONTHLY_BILLING_PERIOD_LABELS: Record<MonthlyBillingPeriod, string> = {
  month: 'Месяц',
};

export const MONTHLY_BILLING_PERIOD_MONTHS: Record<MonthlyBillingPeriod, number> = {
  month: 1,
};

/** Причина изменения тарифа */
export type MonthlyTariffReason = 'indexation' | 'scope' | 'discount' | 'other';

export const MONTHLY_TARIFF_REASON_LABELS: Record<MonthlyTariffReason, string> = {
  indexation: 'Индексация',
  scope: 'Пересмотр объёма',
  discount: 'Скидка',
  other: 'Другое',
};

/** Запись истории тарифа: сумма действует с даты effective_from */
export interface MonthlyTariffEntry {
  id: string;
  amount: number;
  /** Дата вступления в силу, Y-m-d */
  effective_from: string;
  reason?: MonthlyTariffReason;
  comment?: string;
  author?: string;
  created_at: string;
}

/** Дополнительные (сверх абонплаты) работы в рамках цикла */
export interface MonthlyCycleExtra {
  id: string;
  description: string;
  amount: number;
  /** Включать позицию в УПД текущего цикла */
  in_upd: boolean;
  created_at: string;
  author?: string;
}

export interface MonthlyServiceCycle {
  id: string;
  monthly_project_id: string;
  period_year: number;
  period_month: number; // 1..12
  billing_date: string; // ISO
  /** Абонплата за период (тариф × число месяцев периода) */
  amount: number;
  /** Сколько месяцев покрывает цикл (1 / 3 / 12) */
  period_months?: number;
  /** Дополнительные работы за период */
  extras?: MonthlyCycleExtra[];
  survey?: MonthlyCycleSurvey;
  docs_generated: boolean;
  paid: boolean;
  paid_at?: string;
  is_first: boolean;
}

export interface MonthlyDocument {
  id: string;
  monthly_project_id: string;
  cycle_id?: string;
  type:
    | 'act'
    | 'invoice'
    | 'warning_letter'
    | 'upload'
    | 'cp'
    | 'engineer_report'
    | 'contract'
    | 'survey_form'
    | 'to_journal'
    | 'photo_fix'
    | 'protocol'
    // Слоты этапа «Начало работ» (первый месяц обслуживания)
    | 'ws_photo'
    | 'ws_journal'
    | 'ws_scheme'
    | 'ws_protocol'
    // Подтверждения исполнителя внутри расчётного цикла
    | 'visit_confirm'
    | 'to_confirm';
  name: string;
  generated_at: string;
  file_url?: string;
  /** Data URL for locally-stored uploads (monthly projects don't hit the backend files API). */
  data_url?: string;
  mime_type?: string;
  size?: number;
  category?: 'cp' | 'other' | string;
}


export interface MonthlyProject {
  id: string;
  parent_project_id?: string;
  /** Связь с паспортом объекта */
  object_id?: string | number | null;
  request_number: string;
  title: string;
  client_name: string;
  client_inn?: string;
  client_bik?: string;
  client_account?: string;
  client_email?: string;
  client_phone?: string;
  addresses: MonthlyAddress[];
  services: MonthlyServices;
  is_channel_only: boolean;
  no_channels_provided: boolean;
  contract_start_date: string;
  contract_end_date: string;
  billing_day: number; // 1..31
  /** Текущий (действующий) тариф в месяц */
  monthly_amount: number;
  /** Периодичность выставления счетов */
  billing_period?: MonthlyBillingPeriod;
  /** История изменения тарифа */
  tariff_history?: MonthlyTariffEntry[];
  payment_deadline_days: number;
  payment_status: MonthlyPaymentStatus;
  status: MonthlyServiceStatus;
  /** Жизненный цикл договора (приостановка / расторжение) */
  lifecycle_state?: MonthlyLifecycleState;
  suspended_at?: string;
  suspend_reason?: string;
  terminated_at?: string;
  /** Дата расторжения по документам */
  termination_date?: string;
  termination_reason?: string;
  force_majeure: boolean;
  primary_survey?: MonthlyPrimarySurvey;
  cycles: MonthlyServiceCycle[];
  documents: MonthlyDocument[];
  renewal_notified?: boolean;
  created_at: string;
  updated_at: string;
  notes?: string;
  /** Заполненная анкета (шаг 2 мастера создания) */
  questionnaire_data?: QuestionnaireData;
  /** Подпроекты по адресам (из анкеты) */
  sites?: ProjectSite[];
  /** Ответственный инженер (этап «Начало работ») */
  engineer_id?: string;
  engineer_name?: string;
  /** Сохранённое состояние КП (шаг 3 мастера) — можно вернуться и отредактировать */
  cp?: MonthlyCPState;
}

/** Состояние конструктора КП для ежемесячных услуг */
export interface MonthlyCPState {
  generated_at?: string;
  /** Срок действия КП */
  validity?: MonthlyCPValidity;
  /** Конкретная дата — для validity === 'custom' */
  valid_until?: string;
  /** Кол-во экземпляров КП (позже — от лица разных юр. лиц) */
  copies?: number;
  /** Юр. лица (из справочника), от лица которых выставлены экземпляры КП */
  legal_entity_ids?: string[];
  /** Снимок шаблона оформления для каждого экземпляра КП */
  template_ids?: string[];
  discount_percent?: number;
  increase_percent?: number;
  monthly_total?: number;
  onetime_total?: number;
  /** legacy */
  payment_type?: string;

  /** История версий КП (каждая генерация добавляет запись) */
  versions?: MonthlyCPVersion[];
  /** Итог согласования КП с заказчиком */
  outcome?: CPApprovalOutcome;
  outcome_reason?: string;
  outcome_at?: string;
  outcome_history?: MonthlyCPOutcomeEntry[];
  /** Проект CRM, из которого пришло это КП (постгарантийные продажи) */
  source_project_id?: string;
  source_project_title?: string;
}

/** Версия КП на ежемесячные услуги */
export interface MonthlyCPVersion {
  id: string;
  version: number;
  created_at: string;
  author_name?: string;
  monthly_total?: number;
  onetime_total?: number;
  files: string[];
  comment?: string;
}

/** Запись истории согласования КП на ежемесячные услуги */
export interface MonthlyCPOutcomeEntry {
  id: string;
  outcome: CPApprovalOutcome;
  reason?: string;
  cp_version?: number;
  created_at: string;
}

export type MonthlyCPValidity = '1m' | '3m' | 'custom';



export const MONTHLY_COLUMNS: { key: MonthlyServiceStatus; title: string }[] = [
  { key: 'cp', title: 'Формирование КП' },
  { key: 'contract_draft', title: 'Формирование договора' },
  { key: 'draft', title: 'Подписание договора' },
  { key: 'work_start', title: 'Начало работ' },
  { key: 'recurring', title: 'Ежемесячные (цикл)' },
  { key: 'payment', title: 'Оплата (контроль)' },
  { key: 'completed', title: 'Завершён' },
];
