import { describe, expect, it } from 'vitest';
import type { MaintenanceVisitData } from '@/types/maintenance-visit';
import {
  APU_EQUIPMENT_OPTIONS,
  APU_CHANNEL_OWNER_OPTIONS,
  RSPI_EQUIPMENT_OPTIONS,
  isApuChannelEnabled,
  isMaintenanceVisitChecked,
  normalizeLegacyApuChannelData,
  setRspiPersonalAccountUnavailable,
} from './maintenance-visit-form';

describe('maintenance visit form data', () => {
  it('uses the fixed equipment options shown in the maintenance examples', () => {
    expect(APU_EQUIPMENT_OPTIONS).toEqual(['БУУ-02', 'БУУ-3', 'БАО-60', 'БАО-300', 'Клон']);
    expect(RSPI_EQUIPMENT_OPTIONS).toEqual(['РСПИ исп.2', 'РСПИ исп.2Т', 'БМС-VT']);
    expect(APU_CHANNEL_OWNER_OPTIONS).toEqual(['Дисайдер', 'Телесмарт', 'Другое']);
  });

  it('reads imported checkbox values and explicit unchecked channel state', () => {
    expect(isMaintenanceVisitChecked(true)).toBe(true);
    expect(isMaintenanceVisitChecked('Да')).toBe(true);
    expect(isMaintenanceVisitChecked('Нет')).toBe(false);
    expect(isApuChannelEnabled(undefined, '192.0.2.5')).toBe(true);
    expect(isApuChannelEnabled(false, '192.0.2.5')).toBe(false);
  });

  it('splits historical channel values into IP and owner and removes the combined field', () => {
    expect(normalizeLegacyApuChannelData({
      to_apu_main_channel: '172.15.243.230, Телесмарт',
    })).toMatchObject({
      to_apu_main_channel_enabled: true,
      to_apu_main_channel_ip: '172.15.243.230',
      to_apu_main_channel_owner: 'Телесмарт',
    });
    expect(normalizeLegacyApuChannelData({
      to_apu_backup_channel: 'Телесмарт',
    })).toMatchObject({
      to_apu_backup_channel_enabled: true,
      to_apu_backup_channel_owner: 'Телесмарт',
    });
    expect(normalizeLegacyApuChannelData({ to_apu_main_channel: 'Да' })).toEqual({
      to_apu_main_channel_enabled: true,
    });
    expect(normalizeLegacyApuChannelData({ to_apu_backup_channel: 'Нет' })).toEqual({
      to_apu_backup_channel_enabled: false,
    });
    expect(normalizeLegacyApuChannelData({
      to_apu_main_channel: '172.15.243.230, Телесмарт',
      to_apu_main_channel_ip: '192.0.2.1',
      to_apu_main_channel_owner: 'Дисайдер',
    })).toMatchObject({
      to_apu_main_channel_ip: '192.0.2.1',
      to_apu_main_channel_owner: 'Дисайдер',
    });
    expect(normalizeLegacyApuChannelData({
      to_apu_main_channel: 'старый код 123',
    }).to_apu_main_channel).toBe('старый код 123');
  });

  it('fills both personal-account fields when unavailable and preserves manual values when cleared', () => {
    const withUnavailableAccount = setRspiPersonalAccountUnavailable({}, true);
    expect(withUnavailableAccount).toMatchObject({
      to_rspi_lk_not_working: true,
      to_rspi_logs: 'Не работает ЛК',
      to_rspi_log_seconds: 'Не работает ЛК',
    });
    expect(setRspiPersonalAccountUnavailable(withUnavailableAccount, false)).toMatchObject({
      to_rspi_lk_not_working: false,
      to_rspi_logs: '',
      to_rspi_log_seconds: '',
    });

    const manuallyEntered: MaintenanceVisitData = {
      to_rspi_logs: 'Логи получены',
      to_rspi_log_seconds: '24',
    };
    expect(setRspiPersonalAccountUnavailable(manuallyEntered, false)).toMatchObject(manuallyEntered);
  });
});
