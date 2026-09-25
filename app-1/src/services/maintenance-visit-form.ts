import type { MaintenanceVisitData } from '@/types/maintenance-visit';

export const APU_EQUIPMENT_OPTIONS = ['БУУ-02', 'БУУ-3', 'БАО-60', 'БАО-300', 'Клон'] as const;
export const RSPI_EQUIPMENT_OPTIONS = ['РСПИ исп.2', 'РСПИ исп.2Т', 'БМС-VT'] as const;
export const APU_CHANNEL_OWNER_OPTIONS = ['Дисайдер', 'Телесмарт', 'Другое'] as const;

/** Read checkbox values from both the current UI and older/imported text payloads. */
export function isMaintenanceVisitChecked(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value !== 'string') return false;
  const normalized = value.trim().toLocaleLowerCase('ru-RU');
  if (['0', 'false', 'no', 'нет', 'не выбрано', 'unchecked'].includes(normalized)) return false;
  return ['1', 'true', 'yes', 'да', 'выбрано', 'checked'].includes(normalized);
}

/** Preserve imported/legacy channel details while honoring a new explicit checkbox value. */
export function isApuChannelEnabled(
  enabled: unknown,
  legacyValue: unknown,
): boolean {
  if (enabled !== undefined && enabled !== null && enabled !== '') {
    return isMaintenanceVisitChecked(enabled);
  }
  if (typeof legacyValue === 'string') {
    const normalized = legacyValue.trim().toLocaleLowerCase('ru-RU');
    return normalized.length > 0 && !['0', 'false', 'no', 'нет', 'не выбрано', 'unchecked'].includes(normalized);
  }
  return isMaintenanceVisitChecked(legacyValue);
}

export function isRspiPersonalAccountUnavailable(data: MaintenanceVisitData): boolean {
  return isMaintenanceVisitChecked(data.to_rspi_lk_not_working)
    || data.to_rspi_logs === 'Не работает ЛК'
    || data.to_rspi_log_seconds === 'Не работает ЛК';
}

/** Mark the cabinet as unavailable without overwriting manually entered log values. */
export function setRspiPersonalAccountUnavailable(
  data: MaintenanceVisitData,
  unavailable: boolean,
): MaintenanceVisitData {
  if (unavailable) {
    return {
      ...data,
      to_rspi_lk_not_working: true,
      to_rspi_logs: 'Не работает ЛК',
      to_rspi_log_seconds: 'Не работает ЛК',
    };
  }

  return {
    ...data,
    to_rspi_lk_not_working: false,
    to_rspi_logs: data.to_rspi_logs === 'Не работает ЛК' ? '' : data.to_rspi_logs,
    to_rspi_log_seconds: data.to_rspi_log_seconds === 'Не работает ЛК' ? '' : data.to_rspi_log_seconds,
  };
}
