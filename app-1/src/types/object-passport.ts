// Паспорт объекта — мастер-запись физического объекта (адреса)

export type ObjectPassportStatus =
  | 'lead_inspection'
  | 'under_construction'
  | 'active_service'
  | 'archived';

export type ObjectVerificationStatus = 'ai_created' | 'verified';

export const OBJECT_VERIFICATION_LABELS: Record<ObjectVerificationStatus, string> = {
  ai_created: 'Создан с помощью ИИ',
  verified: 'Проверено',
};

export type System112Status =
  | 'not_started'
  | 'tu_requested'
  | 'pending_approval'
  | 'passed'
  | 'failed';

export const OBJECT_STATUS_LABELS: Record<ObjectPassportStatus, string> = {
  lead_inspection: 'Лид / Обследование',
  under_construction: 'Монтаж',
  active_service: 'На обслуживании',
  archived: 'Архив',
};

export const SYSTEM_112_LABELS: Record<System112Status, string> = {
  not_started: 'Не начато',
  tu_requested: 'ТУ запрошены',
  pending_approval: 'На согласовании',
  passed: 'Принято',
  failed: 'Отказ',
};

export interface ObjectSiteContact {
  id: string;
  name: string;
  role?: string;
  phone?: string;
  email?: string;
}

export interface ObjectNetworkDetails {
  ip_addresses: string[];
  vlan?: string;
  sim_numbers: string[];
  vpn_params?: string;
  router_model?: string;
}

export interface ObjectEquipmentItem {
  id: string;
  model: string;
  serial_number?: string;
  install_date?: string;
  warranty_until?: string;
  /** Количество (из спецификации проекта) */
  quantity?: number;
  /** Позиция перенесена из проекта — редактируется только серийник/даты */
  source_project_id?: string;
  source_project_number?: string;
  /** id позиции спецификации проекта — ключ синхронизации */
  source_item_id?: string;
}


export type ObjectAttachmentCategory =
  | 'bti_plans'
  | 'photos_before'
  | 'photos_after'
  | 'as_built_drawings'
  | 'protocols_112'
  | 'other';

export const ATTACHMENT_CATEGORY_LABELS: Record<ObjectAttachmentCategory, string> = {
  bti_plans: 'Планы БТИ',
  photos_before: 'Фото «до»',
  photos_after: 'Фото «после»',
  as_built_drawings: 'Исполнительные чертежи',
  protocols_112: 'Протоколы 112',
  other: 'Прочее',
};

export interface ObjectAttachment {
  id: string;
  category: ObjectAttachmentCategory;
  name: string;
  url?: string;
  mime_type?: string;
  size?: number;
  created_at?: string;
  /** Файл пришёл из связанного проекта (не загружен в паспорт напрямую) */
  source_project_id?: string;
}

export interface ObjectPassport {
  id: string;
  object_code?: string;
  address: string;
  client_id?: string;
  client_name?: string;
  client_inn?: string;
  responsible_engineer_id?: string | null;
  responsible_engineer?: { id: string; name: string; role?: string };
  maintenance_periodicity?: string;
  next_maintenance_date?: string | null;
  status: ObjectPassportStatus;
  verification_status: ObjectVerificationStatus;
  verification_source?: string;
  verified_by_employee_id?: string | null;
  verified_at?: string | null;
  verification_note?: string;
  contacts_on_site: ObjectSiteContact[];
  access_rules?: string;

  tu_number?: string;
  tu_issued_date?: string;
  tu_expiry_date?: string;
  system_112_status: System112Status;

  network_details: ObjectNetworkDetails;
  equipment_list: ObjectEquipmentItem[];
  attachments: ObjectAttachment[];

  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export const emptyNetworkDetails = (): ObjectNetworkDetails => ({
  ip_addresses: [],
  sim_numbers: [],
  vlan: '',
  vpn_params: '',
  router_model: '',
});

/** Сколько дней осталось до истечения ТУ (отрицательное — просрочено) */
export function daysUntil(date?: string): number | undefined {
  if (!date) return undefined;
  const target = new Date(`${date}T00:00:00`);
  if (Number.isNaN(target.getTime())) return undefined;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

export const TU_WARNING_DAYS = 60;
