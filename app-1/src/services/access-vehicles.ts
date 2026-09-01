import type { AccessVehicle } from '@/types/project';

/** Converts current structured values and legacy free-form text to vehicle rows. */
export function normalizeAccessVehicles(value: AccessVehicle[] | string | undefined): AccessVehicle[] {
  if (Array.isArray(value)) {
    return value.length ? value.map((vehicle) => ({
      make_model: vehicle?.make_model ?? '',
      plate: vehicle?.plate ?? '',
      driver: vehicle?.driver ?? '',
    })) : [{ make_model: '', plate: '', driver: '' }];
  }
  const legacy = (value ?? '').trim();
  if (!legacy) return [{ make_model: '', plate: '', driver: '' }];
  return legacy.split('\n').map((line) => {
    const parts = line.split(/[,;]/).map((part) => part.trim());
    return { make_model: parts[0] ?? '', plate: parts[1] ?? '', driver: parts[2] ?? '' };
  });
}
