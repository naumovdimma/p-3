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

/** Split historical combined channel values into the fields used by the form. */
export function normalizeLegacyApuChannelData(data: MaintenanceVisitData): MaintenanceVisitData {
  const next = { ...data };
  const channels = [
    ['to_apu_main_channel', 'to_apu_main_channel_enabled', 'to_apu_main_channel_ip', 'to_apu_main_channel_owner'],
    ['to_apu_backup_channel', 'to_apu_backup_channel_enabled', 'to_apu_backup_channel_ip', 'to_apu_backup_channel_owner'],
  ] as const;

  for (const [legacyKey, enabledKey, ipKey, ownerKey] of channels) {
    const legacyValue = typeof next[legacyKey] === 'string' ? next[legacyKey].trim() : '';
    const currentIp = typeof next[ipKey] === 'string' ? next[ipKey].trim() : '';
    const currentOwner = typeof next[ownerKey] === 'string' ? next[ownerKey].trim() : '';
    const ipMatch = legacyValue.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/);
    const ip = ipMatch?.[0] || (currentIp && legacyValue.includes(currentIp) ? currentIp : '');
    const remainder = legacyValue
      .replace(ipMatch?.[0] || (currentIp && legacyValue.includes(currentIp) ? currentIp : '\u0000'), '')
      .replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, '')
      .trim();
    const normalizedLegacy = legacyValue.toLocaleLowerCase('ru-RU');
    const isCheckboxValue = ['да', 'нет', 'true', 'false', '1', '0', 'yes', 'no'].includes(normalizedLegacy);
    const looksLikeOwner = Boolean(remainder && !/\d/.test(remainder) && !isCheckboxValue);
    const owner = currentOwner || (looksLikeOwner ? remainder : '');
    const wasEnabled = isApuChannelEnabled(next[enabledKey], legacyValue);

    if (!currentIp && ip) next[ipKey] = ip;
    if (!currentOwner && owner) next[ownerKey] = owner;
    if (next[enabledKey] === undefined || next[enabledKey] === null || next[enabledKey] === '') {
      if (isCheckboxValue) next[enabledKey] = wasEnabled;
      else if (wasEnabled || ip || owner) next[enabledKey] = true;
    }

    // Keep odd historical text unless it has been separated or is just the
    // old channel checkbox marker.
    if (!legacyValue || ip || owner || isCheckboxValue) delete next[legacyKey];
  }

  return next;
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
