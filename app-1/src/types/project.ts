// ==========================================
// ERP Project State - Full Type System
// ==========================================

export type ContractStatus = 'ours' | 'client' | 'none';
export type ISPStatus = 'pending' | 'active' | 'inactive';
export type Submission112Status = 'not_submitted' | 'pending' | 'approved' | 'rejected';
export type LeadSource = 'email' | 'phone' | 'whatsapp' | 'telegram' | 'website_form' | 'agent' | 'auction';
export type LeadChannel = 'email' | 'phone' | 'whatsapp' | 'telegram' | 'website_form';
export type ProjectPriority = 'low' | 'medium' | 'high' | 'critical';
export type CPStatus = 'none' | 'generated' | 'sent';
export type PaymentType = 'auction' | 'quotation_portal' | 'direct_portal' | 'direct_commercial' | 'none';
export type DirectCommercialFormat = 'paper' | 'edo';
export type AuctionFZ = '44' | '223' | 'other';

/** Legacy type kept only so historic API snapshots remain readable. New КП do not persist it. */
export type CPKind = 'standard' | 'refined';
/** Historic display labels; the constructor no longer exposes or writes this field. */
export const CP_KIND_LABELS: Record<CPKind, string> = { standard: 'Типовое', refined: 'Уточнённое' };

/** Версия КП — фиксируется при каждой генерации */
export interface CPVersionItem {
  /** Stable catalog/scope references added in v2; optional for historic snapshots. */
  priceId?: string;
  siteId?: string;
  /** Раздел КП (система); у исторических снимков отсутствует. */
  section?: string;
  name: string;
  unit: string;
  qty: number;
  price: number;
  is_monthly: boolean;
  /** Дата периода предоставления (YYYY-MM-DD); у старых снимков отсутствует. */
  period_date?: string;
}

export interface CPVersion {
  id: string;
  version: number;
  kind?: CPKind;
  created_at: string;
  author_name?: string;
  total_one_time?: number;
  total_monthly?: number;
  files: string[];
  comment?: string;
  /** Снимок состава КП — используется для автозаполнения счёта */
  items?: CPVersionItem[];
}

/** Виды текстовых блоков итогового КП. */
export type CPTextBlockKind = 'docTitle' | 'intro' | 'tableTitle' | 'scope' | 'note' | 'total';

/**
 * Настраиваемая фраза итогового КП. Типовой набор и правила отбора живут в
 * `@/lib/cp-text-blocks`; в конкретном КП сохраняется готовый список с правками.
 */
export interface CPTextBlock {
  /** Постоянный ключ типовой фразы или сгенерированный ключ своей фразы. */
  id: string;
  kind: CPTextBlockKind;
  text: string;
  /** Система проекта, к которой относится фраза; пусто — общая фраза. */
  system?: ProjectSiteSystemKey;
  enabled: boolean;
  /** Фраза добавлена пользователем, а не взята из справочника. */
  custom?: boolean;
}

/** Pricing snapshot for one directory legal entity. */
export interface CPEntityPricing {
  legal_entity_id: string;
  /** Snapshot of the directory template used for this entity's CP. */
  template_id?: string;
  cost: number;
  discount_percent?: number;
  markup_percent?: number;
  manual_price?: number;
  final_price: number;
  version: number;
  files: string[];
  updated_at: string;
}

/** КП партнёра/поставщика, собираемое для расчёта НМЦК */
export interface PartnerCP {
  id: string;
  partner_name: string;
  amount?: number;
  received_at?: string;
  file_name?: string;
  /** Путь к загруженному файлу КП партнёра (для открытия/скачивания) */
  file_path?: string;
  /** ID файла в реестре файлов проекта */
  file_id?: string;
  note?: string;
}

/** Итог согласования КП с заказчиком */
export type CPApprovalOutcome = 'pending' | 'approved' | 'revision' | 'rejected';

export const CP_OUTCOME_LABELS: Record<CPApprovalOutcome, string> = {
  pending: 'На согласовании',
  approved: 'Согласовано',
  revision: 'На доработку',
  rejected: 'Отказ',
};

/** Запись истории согласования КП */
export interface CPOutcomeHistoryEntry {
  id: string;
  outcome: CPApprovalOutcome;
  reason?: string;
  /** Версия КП, к которой относится решение */
  cp_version?: number;
  author_name?: string;
  created_at: string;
}


export type KanbanColumn = 'incoming' | 'sales_quiz' | 'cp_approval' | 'supply' | 'installation' | 'mounting' | 'commissioning' | 'handover_112' | 'documents' | 'maintenance' | 'completed' | 'cancelled' | 'archived';

/**
 * Код роли сотрудника совпадает с кодом роли доступа CRM (см. RoleContext),
 * чтобы карточка сотрудника и матрица прав не расходились.
 */
export type EmployeeRole = import('@/contexts/RoleContext').UserRole;

export interface Employee {
  id: string;
  name: string;
  role: EmployeeRole;
  position?: string;
  email: string;
  phone: string;
  avatar?: string;
  /** Дополнительные рабочие функции; не заменяют основную роль доступа. */
  job_functions?: EmployeeRole[];
  /** Неактуальные сотрудники деактивируются, но история сохраняется. */
  is_active?: boolean;
}

// ── Questionnaire enums ──
export type ObjectStatus = 'construction' | 'active';
export type SurveyStage = 'before_cp' | 'after_cp';
export type RspiState = 'submitted' | 'not_submitted';

export type ProjectWorkType =
  | 'montazh_bao' | 'montazh_ktso' | 'montazh_rspi' | 'montazh_tandem'
  | 'montazh_oso' | 'montazh_soue' | 'montazh_sps'
  | 'proekt_rso' | 'proekt_rspi' | 'proekt_sps' | 'proekt_soue' | 'proekt_oso'
  | 'dodelka_bao' | 'dodelka_ktso' | 'dodelka_rspi' | 'dodelka_tandem'
  | 'dodelka_soue' | 'dodelka_oso' | 'dodelka_sps'
  | 'to_bao' | 'to_ktso' | 'to_rspi'
  | 'kanal_1_bao' | 'kanal_2_bao' | 'kanal_tandem'
  | 'montazh_bao_kanal_3' | 'otdelnaya_postavka' | 'other';

export interface QuestionnaireContact {
  id: string;
  full_name: string;
  position?: string;
  phone?: string;
  email?: string;
  comment?: string;
}

/** Блок работ по ТО (АПУ / РСПИ): выбранное оборудование + перечень работ */
export interface MaintenanceWorkBlock {
  equipment?: string;
  works: string[];
}

export interface QuestionnaireSiteData {
  site_id: string;
  object_name: string;
  object_status: ObjectStatus;
  bti_plan_uploaded: boolean;
  /** ТО АПУ — только для ежемесячных услуг */
  to_apu?: MaintenanceWorkBlock;
  /** ТО РСПИ — только для ежемесячных услуг */
  to_rspi?: MaintenanceWorkBlock;
}


export interface QuestionnaireData {
  // Contact info
  full_name: string;
  inn: string;
  contact_email: string;
  contact_phone: string;
  contact_messengers: string;

  /** Дополнительные контакты (ФИО, должность, телефон, почта, комментарий) */
  contacts?: QuestionnaireContact[];


  // Object info (первый адрес — для обратной совместимости)
  object_name: string;
  object_address: string;
  object_status: ObjectStatus;
  bti_plan_uploaded: boolean;

  // Данные по каждому подпроекту/адресу
  sites_data?: QuestionnaireSiteData[];

  // Survey
  needs_survey: boolean;
  survey_stage?: SurveyStage;

  // Yes/No technical checks
  has_tu_tt: boolean;
  has_project_rso_ospi: boolean;
  has_fire_safety_project: boolean;
  has_voice_alert_system: boolean;
  has_fire_alarm_sps: boolean;
  has_rspi_one_channel: boolean;
  rspi_state?: RspiState;

  // Project types (multi-select)
  project_types: ProjectWorkType[];

  // Agent block
  lead_source_info: string;
  manager_assigned: string;
  client_reward: string;
}

// ── Legacy enums kept for backward compatibility ──
export type ObjectType = 'warehouse' | 'office' | 'mall' | 'production' | 'residential' | 'other';
export type CableInfrastructure = 'yes' | 'no' | 'partial';
export type WorkSchedule = '24_7' | 'schedule';
export type DataTransmission = 'wired' | '4g' | 'radio';
export type WorkComplexity = 'height' | 'aggressive' | 'confined';
export type ContractForm = 'ours' | 'client';
export type PurchaseType = 'direct' | 'tender' | 'auction';

export interface SalesStage {
  leads_source: LeadSource;
  questionnaire_filled: boolean;
  questionnaire_data?: QuestionnaireData;
  cp_status: CPStatus;
  cp_generated: boolean;
  contract_status: ContractStatus;
  contract_file_uploaded: boolean;
  legal_checked: boolean;
  advance_paid: boolean;
  survey_date?: string;
  survey_result?: string;
  /** ── Бесплатное обследование до КП (процесс 1.2) ── */
  survey_engineer_id?: string;
  survey_engineer_name?: string;
  survey_requested?: boolean;
  survey_photos_uploaded?: boolean;
  survey_video_uploaded?: boolean;
  survey_schemes_uploaded?: boolean;
  survey_completed_at?: string;
  expert_requested?: boolean;
  expert_name?: string;

  // Installer workflow
  installer_requested: boolean;
  installer_assigned_id?: string;
  installer_assigned_name?: string;
  installer_crew_document_ready: boolean;
  installer_crew_document_sent: boolean;
  // CP constructor
  cp_deadline?: string;
  /** Объединять одинаковые даты периода в одну ячейку (по умолчанию да). */
  cp_merge_periods?: boolean;
  cp_discount_percent?: number;
  cp_price_override?: number;
  cp_price_increase_percent?: number;
  /** ── Версионность КП (процессы 1.3-1.5) ── */
  cp_kind?: CPKind;
  cp_versions?: CPVersion[];
  /** Переименованные заголовки разделов КП: ключ раздела → заголовок. */
  cp_section_titles?: Record<string, string>;
  /** Настроенные тексты итогового КП: верхняя надпись, примечания, итоги. */
  cp_text_blocks?: CPTextBlock[];
  /** Selected directory entities and their per-entity versioned pricing. */
  cp_legal_entity_ids?: string[];
  cp_entity_pricing?: Record<string, CPEntityPricing>;
  partner_cps?: PartnerCP[];
  cp_outcome?: CPApprovalOutcome;
  cp_outcome_reason?: string;
  cp_outcome_at?: string;
  cp_outcome_history?: CPOutcomeHistoryEntry[];

  // Payment type
  payment_type: PaymentType;
  auction_platform?: string;
  auction_fz?: AuctionFZ;
  auction_documents?: string;
  direct_commercial_format?: DirectCommercialFormat;
  advance_amount?: number;
  advance_is_percent?: boolean;
  // Contract stage
  has_advance: boolean;
  advance_payment_confirmed: boolean;
  required_next_stage_docs: string[];
  ai_contract_review?: string;
  contract_generated: boolean;
  // Procurement workflow steps
  // Direct commercial
  direct_offer_sent: boolean;
  direct_tz_agreed: boolean;
  direct_signed: boolean;
  // Quotation portal
  portal_tz_agreed: boolean;
  portal_ks_done: boolean;
  portal_offers_signed: boolean;
  portal_agreed: boolean;
  portal_signed: boolean;
  // Auction
  auction_tz_agreed: boolean;
  auction_registration_done: boolean;
  auction_special_account: boolean;
  auction_bid_submitted: boolean;
  auction_bidding_done: boolean;
  auction_agreed: boolean;
  auction_contract_secured: boolean;
  auction_signed: boolean;

  /** ── Блок B: Торги и банковская гарантия ── */
  tender_platform?: string;
  tender_number?: string;
  tender_lot?: string;
  tender_ready_registration?: boolean;
  tender_ready_signature?: boolean;
  tender_ready_accreditation?: boolean;
  tender_ready_bid_security?: boolean;
  tender_price_min?: number;
  tender_price_target?: number;
  tender_price_start?: number;
  tender_price_final?: number;
  tender_result?: TenderResult;
  tender_result_note?: string;
  /** Данные, подтянутые из ЕИС */
  tender_subject?: string;
  tender_customer?: string;
  tender_customer_inn?: string;
  tender_submission_deadline?: string;
  tender_bid_security?: number;
  tender_contract_security?: number;
  tender_eis_url?: string;
  tender_eis_synced_at?: string;

  /** Банковская гарантия */
  bg_required?: boolean;
  bg_bank?: string;
  bg_amount?: number;
  bg_valid_until?: string;
  bg_status?: BankGuaranteeStatus;
  bg_file_uploaded?: boolean;
  /** Номер БГ, присвоенный банком */
  bg_number?: string;
  /** Комиссия банка за выдачу БГ, % от суммы */
  bg_commission_percent?: number;
  /** Даты движения по БГ */
  bg_requested_at?: string;
  bg_received_at?: string;
  /** БГ закрыта / обеспечение возвращено */
  bg_returned?: boolean;
  /** Сформирована заявка в банк на выдачу БГ */
  bg_application_generated?: boolean;
  /** Обеспечение заявки возвращено после торгов */
  tender_bid_security_returned?: boolean;
  /** Протокол разногласий */
  disagreement_protocol_status?: DisagreementProtocolStatus;
  disagreement_protocol_uploaded?: boolean;
  disagreement_protocol_note?: string;
}

export type TenderResult = 'pending' | 'won' | 'lost' | 'cancelled';
export type BankGuaranteeStatus = 'none' | 'requested' | 'received' | 'rejected' | 'expired';

export type DisagreementProtocolStatus = 'none' | 'sent' | 'accepted' | 'rejected';

export type InvoiceRequestStatus = 'none' | 'requested' | 'received';

export interface EquipmentItem {
  id: string;
  name: string;
  quantity: number;
  reserved: boolean;
  stock_available: number | null;
  passport_photo?: string;
}

export interface SupplierRequest {
  id: string;
  supplier_name: string;
  supplier_email: string;
  status: InvoiceRequestStatus;
  invoice_file?: string;
  requested_at?: string;
}

/** ── Закупочный цикл (процесс 8): КП поставщиков → выбор → оплата → поставка → приёмка ── */
export type SupplierOfferStatus = 'requested' | 'received' | 'selected' | 'rejected';

export const SUPPLIER_OFFER_STATUS_LABELS: Record<SupplierOfferStatus, string> = {
  requested: 'Запрошено',
  received: 'Получено',
  selected: 'Выбрано',
  rejected: 'Отклонено',
};

export interface SupplierOffer {
  id: string;
  supplier_name: string;
  amount?: number;
  delivery_days?: number;
  received_at?: string;
  status: SupplierOfferStatus;
  file_name?: string;
  file_id?: string;
  note?: string;
}

export interface SupplyStage {
  equipment_list: EquipmentItem[];
  supplier_requests: SupplierRequest[];
  supplier_invoices_uploaded: boolean;
  equipment_ready: boolean;
  logistics_assignee_id: string;
  /** Сравнение КП поставщиков */
  supplier_offers?: SupplierOffer[];
  /** Оплата выбранного поставщика */
  purchase_paid?: boolean;
  purchase_paid_at?: string;
  /** Контроль поставки */
  delivery_expected_at?: string;
  delivery_arrived_at?: string;
  /** Приёмка и постановка на склад */
  acceptance_done?: boolean;
  acceptance_note?: string;
  warehouse_received?: boolean;
  /** Служебные флаги автоматизации (чтобы не дублировать задачи) */
  delivery_control_task_created?: boolean;
  acceptance_task_created?: boolean;
  delivery_escalated_at?: string;
  supplier_claim_sent_at?: string;
}


export type ChannelType = 'internet' | 'sim';
export type SupervisorStatus = 'pending' | 'approved' | 'rejected';
export type ApplicationStatus = 'none' | 'submitted' | 'in_review' | 'approved' | 'rejected';

export interface ProductionExternalTask {
  id: string;
  title: string;
  assignee_role: string;
  done: boolean;
}

export interface AccessVehicle {
  make_model: string;
  plate: string;
  driver: string;
}

/** Пункт чек-листа пусконаладочных работ (ПНР) */
export interface PnrChecklistItem {
  id: string;
  label: string;
  done: boolean;
  note?: string;
}

export const PNR_CHECKLIST_DEFAULT: PnrChecklistItem[] = [
  { id: 'pnr_setup', label: 'Настройка оборудования', done: false },
  { id: 'pnr_link', label: 'Связь со станцией мониторинга', done: false },
  { id: 'pnr_integrate', label: 'Интеграция с ОСО/СОУЭ', done: false },
  { id: 'pnr_program', label: 'Программирование сценариев', done: false },
  { id: 'pnr_reserve', label: 'Резервирование канала', done: false },
  { id: 'pnr_scenarios', label: 'Проверка сценариев', done: false },
];

export interface ProductionStage {
  uploaded_docs: Record<string, boolean>;
  uploaded_application_docs: Record<string, boolean>;
  external_tasks: ProductionExternalTask[];
  welcome_letter_sent: boolean;
  registered_in_1c: boolean;
  materials_reserved: boolean;
  invoice_forms_filled: boolean;
  application_docs_ready: boolean;
  tu_tt_application_filled: boolean;
  /** ── Пропуска и допуски (процесс 9) ── */
  access_docs?: Record<string, boolean>;
  /** Список сотрудников на допуск (ФИО, по одному в строке) */
  access_employees?: string;
  /** Автомобили на пропуск; string сохраняет совместимость со старыми данными */
  access_vehicles?: AccessVehicle[] | string;
  /** Ответственный за производство работ */
  works_responsible?: string;
  /** ── Проектирование (процесс 9): задача проектировщику после обследования ── */
  designer_assignee_id?: string;
  designer_assignee_name?: string;
  design_task_created?: boolean;
  cable_journal_uploaded?: boolean;
  executive_scheme_uploaded?: boolean;
  /** Корректировка исполнительной схемы после монтажа */
  executive_scheme_corrected?: boolean;
  /** ── Пусконаладка ПНР (процесс 10) ── */
  pnr_checklist?: PnrChecklistItem[];
  pnr_completed?: boolean;
}

export interface ApplicationsStage {
  channel_org_file: boolean;
  channel_org_email_sent: boolean;
  channel_org_approved: boolean;
  channel_disconnect_file: boolean;
  channel_disconnect_email_sent: boolean;
  channel_disconnect_approved: boolean;
  tu_application_file: boolean;
  tu_proxy_checked: boolean;
  tu_ownership_file: boolean;
  tu_status: ApplicationStatus;
  tt_application_file: boolean;
  tt_proxy_checked: boolean;
  tt_ownership_file: boolean;
  tt_status: ApplicationStatus;
}

export interface ImplementationStage {
  equipment_reserved: boolean;
  isp_status: ISPStatus;
  sim_activated: boolean;
  installation_photos: string[];
  bti_drawing_uploaded: boolean;
  video_fixation_link: string;
  installation_date: string;
  installation_assignee_id: string;
  delivery_assignee_id: string;
  ip_address: string;
  installation_act_uploaded: boolean;
  site_confirmed: boolean;
  /** Чек-лист монтажа: ключ работы → выполнено */
  mounting_checklist?: Record<string, boolean>;
  /** Серийные номера по позициям спецификации: id позиции → серийник */
  mounting_serials?: Record<string, string>;
  /** Сформированные монтажные документы: label → сформирован */
  mounting_docs?: Record<string, boolean>;
  /** Замечания/примечания по монтажу (попадают в акт) */
  mounting_note?: string;
  /** План БТИ принят из паспорта объекта (имя файла) */
  bti_plan_from_passport?: string;
  channel_type: ChannelType;
  sim_number: string;
  supervisor_status: SupervisorStatus;
  supervisor_remarks: string;
  signal_test_result?: 'not_tested' | 'success' | 'fail';
  signal_test_note?: string;
  // Activation stage fields
  is_construction: boolean;
  our_project: boolean;
  bti_plan_file: boolean;
  mounting_complete: boolean;
  project_docs_ready: boolean;
  // RSO submission docs
  rso_application: boolean;
  rso_tu_copy: boolean;
  rso_mounting_acts: boolean;
  rso_equipment_passports: boolean;
  rso_maintenance_contract: boolean;
  rso_channel_contract: boolean;
  rso_bti_plans: boolean;
  rso_equipment_location: boolean;
  rso_project_docs: boolean;
  rso_status: ApplicationStatus;
  // Channel activation
  channel_activation_file: boolean;
  channel_activation_email_sent: boolean;
  // RSPI (CASPI) submission docs
  rspi_application: boolean;
  rspi_mounting_acts: boolean;
  rspi_contractor_license: boolean;
  rspi_maintenance_contract: boolean;
  rspi_maintenance_license: boolean;
  rspi_fire_alarm_contract: boolean;
  rspi_fire_alarm_license: boolean;
  rspi_bti_plans: boolean;
  rspi_equipment_location: boolean;
  rspi_project_docs: boolean;
  rspi_channel_contract: boolean;
  rspi_status: ApplicationStatus;
  // Construction docs
  maintenance_prep_contract: boolean;
  /** ── Оплата выезда сотрудника Системы-112 (процесс 11) ── */
  s112_visit_date?: string;
  s112_visit_amount?: number;
  s112_visit_paid?: boolean;
  s112_visit_act_uploaded?: boolean;
  /** Цикл переподачи заявки при замечаниях (РСО) */
  rso_resubmit_count?: number;
  rso_remark?: string;
  /** Цикл переподачи заявки при замечаниях (РСПИ) */
  rspi_resubmit_count?: number;
  rspi_remark?: string;
}

export type Submission112Step = 'submitted' | 'review' | 'site_visit' | 'signal_check';

export interface HandoverStage {
  application_number: string;
  submission_112_status: Submission112Status;
  submission_112_date: string;
  submission_112_step: Submission112Step;
  signal_act_uploaded: boolean;
  doc_monitoring_contract: boolean;
  doc_monitoring_contract_original: boolean;
  doc_maintenance_contract: boolean;
  doc_maintenance_contract_original: boolean;
  doc_pnr_acts: boolean;
  doc_pnr_acts_original: boolean;
  documents_storage_location: string;
  signal_confirmed: boolean;
  client_present: boolean;
  handover_media: string[];
  closing_documents_signed: boolean;
  final_act_generated: boolean;
  final_payment_received: boolean;
  communication_first_payment: number;
  // Executive documentation stage
  acceptance_act: boolean;
  executive_drawing: boolean;
  closing_accounting_docs: boolean;
  cover_letter: boolean;
  ai_drawing_generated: boolean;
  // Closing documents stage
  accounting_closing_docs: boolean;
  invoices_and_acts: boolean;
  is_monthly_service: boolean;
}

export type MaintenanceStatus = 'active' | 'suspended' | 'emergency';
export type MaintenanceContractType = 'warranty' | 'paid';
export type MonitoringConnectionStatus = 'online' | 'offline';
export type CommunicationPayer = 'client' | 'us';
export type ServiceRequestStatus = 'new' | 'assigned' | 'in_progress' | 'completed';

export interface MaintenanceLog {
  id: string;
  date: string;
  description: string;
  engineer_name: string;
  act_uploaded?: boolean;
}

export interface MonthlyPayment {
  id: string;
  month: string;
  status: 'paid' | 'debt';
  amount: number;
}

export interface ServiceRequest {
  id: string;
  date: string;
  reason: string;
  engineer_name: string;
  status: ServiceRequestStatus;
  act_uploaded: boolean;
  photos: string[];
}

export interface MaintenanceStage {
  maintenance_engineer_id: string;
  monthly_billing_active: boolean;
  logs: MaintenanceLog[];
  status: MaintenanceStatus;
  contract_type: MaintenanceContractType;
  monitoring_connection: MonitoringConnectionStatus;
  last_service_date: string;
  next_service_date: string;
  monthly_fee: number;
  communication_fee: number;
  communication_payer: CommunicationPayer;
  payment_history: MonthlyPayment[];
  service_requests: ServiceRequest[];
}

/** ── Постгарантийные продажи и гарантийное сопровождение (процессы 17, 23) ── */
export type UpsellStatus = 'pending' | 'in_progress' | 'won' | 'declined';
export type WarrantyClaimKind = 'visit' | 'replacement' | 'consultation';
export type WarrantyClaimStatus = 'new' | 'in_progress' | 'closed';

export const UPSELL_STATUS_LABELS: Record<UpsellStatus, string> = {
  pending: 'Не начато',
  in_progress: 'В работе',
  won: 'Продано',
  declined: 'Отказ',
};

export const WARRANTY_CLAIM_KIND_LABELS: Record<WarrantyClaimKind, string> = {
  visit: 'Выезд',
  replacement: 'Замена оборудования',
  consultation: 'Консультация',
};

export const WARRANTY_CLAIM_STATUS_LABELS: Record<WarrantyClaimStatus, string> = {
  new: 'Новое',
  in_progress: 'В работе',
  closed: 'Закрыто',
};

export interface WarrantyClaim {
  id: string;
  date: string;
  kind: WarrantyClaimKind;
  description: string;
  engineer_name?: string;
  status: WarrantyClaimStatus;
  resolution?: string;
  closed_at?: string;
}

export interface AftercareStage {
  /** Срок гарантии на объект (по проекту) */
  warranty_months?: number;
  warranty_until?: string;
  /** Что предложено заказчику после сдачи */
  offer_maintenance?: boolean;
  offer_monitoring?: boolean;
  offer_channels?: boolean;
  offer_upgrade?: boolean;
  upsell_status?: UpsellStatus;
  upsell_comment?: string;
  upsell_contacted_at?: string;
  /** Созданный из проекта договор ТО (/monthly) */
  monthly_project_id?: string;
  /** Итог завершения проекта и договорённости о повторном контакте. */
  closure?: ProjectClosure;
  claims: WarrantyClaim[];
}

export type ProjectClosureDisposition = 'work_completed' | 'deal_not_concluded';
export type ProjectFutureCooperation = 'possible' | 'no';

export interface ProjectClosure {
  disposition: ProjectClosureDisposition;
  future_cooperation: ProjectFutureCooperation;
  reason: string;
  follow_up_date?: string;
  closed_at: string;
  closed_by?: string;
}



export interface ProjectAssignees {
  head_manager?: Employee;
  object_manager?: Employee;
  engineer?: Employee;
  designer?: Employee;
  supply?: Employee;
  accountant?: Employee;
  installation_team?: Employee;
}

export type StageDeadlines = Partial<Record<KanbanColumn, string>>;

/**
 * Ключи инженерных систем. Полный справочник и подписи — в
 * `@/lib/system-catalog`; новый ключ добавляется там и в этом типе.
 */
export type ProjectSiteSystemKey =
  | 'fire' | 'soue' | 'video' | 'access' | 'alarm'
  | 'rspi' | 'channels' | 'apu';

export interface ProjectSite {
  id: string;
  address: string;
  /** Ссылка на паспорт объекта (реестр «Объекты») */
  object_id?: string;
  systems: ProjectSiteSystemKey[];
  /** Тип объекта: жилой / коммерческий / промышленный и т.п. */
  object_type?: string;
  /** Опциональный ответственный по адресу (переопределяет общий по проекту) */
  object_manager_id?: string;
  engineer_id?: string;
}

export interface Project {
  id: string;
  /** Прямая связь с лидом, из которого создан проект. */
  lead_id?: string;
  request_number: string;
  title: string;
  client_name: string;
  client_phone?: string;
  client_email?: string;
  client_inn?: string;
  /** БИК банка заказчика */
  client_bik?: string;
  /** Расчётный счёт заказчика */
  client_account?: string;
  client_comment?: string;
  lead_channel: LeadChannel;
  /** Главный адрес (первый из sites), сохраняется для обратной совместимости */
  address: string;
  /** Подпроекты по адресам; каждый со своим набором систем и типом объекта */
  sites?: ProjectSite[];
  /** Основной паспорт объекта (первый из выбранных) */
  object_id?: string;
  /** Ссылка или сетевой путь к папке проекта на сервере организации */
  project_folder_url?: string;
  priority: ProjectPriority;
  column: KanbanColumn;
  created_at: string;
  updated_at: string;
  deadline?: string;
  stage_deadlines?: StageDeadlines;
  assignees: ProjectAssignees;
  sales: SalesStage;
  supply: SupplyStage;
  production: ProductionStage;
  applications: ApplicationsStage;
  implementation: ImplementationStage;
  handover: HandoverStage;
  maintenance: MaintenanceStage;
  aftercare?: AftercareStage;

  notes: string;
}

export interface DocumentTemplate {
  id: string;
  name: string;
  type: 'cp' | 'contract' | 'submission_112' | 'act';
  description: string;
  placeholders: string[];
}

export interface UploadedFile {
  id: string;
  project_id: string;
  name: string;
  type: 'installation_photo' | 'contract_scan' | 'bti_plan' | 'other';
  url: string;
  uploaded_at: string;
}

export interface AIMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface TimelineEntry {
  id: string;
  project_id: string;
  action: string;
  from_column?: KanbanColumn;
  to_column?: KanbanColumn;
  user_name: string;
  timestamp: string;
}

export interface GuardCheckItem {
  label: string;
  passed: boolean;
  field: string;
}

export interface GuardResult {
  canMove: boolean;
  checks: GuardCheckItem[];
}

export type ViewDensity = 'compact' | 'cozy';
