export type MaintenanceVisitStatus = 'draft' | 'in_progress' | 'submitted' | 'verified' | 'rework';

export interface MaintenanceVisitData {
  contacts?: string;
  to_apu_equipment?: string;
  to_apu_main_channel?: string;
  to_apu_main_channel_enabled?: boolean | string;
  to_apu_main_channel_ip?: string;
  to_apu_main_channel_owner?: string;
  to_apu_backup_channel?: string;
  to_apu_backup_channel_enabled?: boolean | string;
  to_apu_backup_channel_ip?: string;
  to_apu_backup_channel_owner?: string;
  to_apu_wipe?: boolean | string;
  to_apu_configs?: boolean | string;
  to_apu_signal?: boolean | string;
  to_apu_comment?: string;
  to_apu_photos?: string[];
  to_rspi_equipment?: string;
  to_rspi_fire?: boolean | string;
  to_rspi_tandem?: boolean | string;
  to_rspi_ktso?: boolean | string;
  to_rspi_station_number?: string;
  to_rspi_regulation?: boolean | string;
  to_rspi_wipe?: boolean | string;
  to_rspi_activation?: boolean | string;
  to_rspi_video?: boolean | string;
  to_rspi_battery?: boolean | string;
  to_rspi_logs?: string;
  to_rspi_log_seconds?: string;
  to_rspi_lk_not_working?: boolean | string;
  to_rspi_files?: string[];
  journal_copies?: string;
  journal_photo?: string[];
  /** Legacy text values may exist; new submissions attach files under this field ID. */
  second_journal?: string | string[];
  customer_representative?: string;
  closing_documents_accepted_by?: string;
  closing_files?: string[];
  note_for_self?: string;
  note_for_technical_department?: string;
  note_for_admin_department?: string;
  note_for_director?: string;
  [key: string]: unknown;
}

export interface MaintenanceVisitFile {
  id: string;
  original_name?: string;
  path?: string;
  category?: string;
  mime_type?: string;
  size?: number;
  created_at?: string;
}

export interface MaintenanceVisit {
  id: string;
  object_id: string;
  object_address?: string;
  monthly_project_id?: string | null;
  engineer_employee_id?: string | null;
  engineer_name?: string | null;
  legacy_merged?: boolean;
  visit_date?: string | null;
  status: MaintenanceVisitStatus;
  data: MaintenanceVisitData;
  last_changed_fields: string[];
  last_saved_by_employee_id?: string | null;
  last_saved_by_name?: string | null;
  last_saved_at?: string | null;
  created_at?: string;
  updated_at?: string;
  files?: MaintenanceVisitFile[];
}

export const MAINTENANCE_VISIT_STATUS_LABELS: Record<MaintenanceVisitStatus, string> = {
  draft: 'Черновик',
  in_progress: 'Заполняется',
  submitted: 'На проверке',
  verified: 'Проверено',
  rework: 'На доработке',
};
