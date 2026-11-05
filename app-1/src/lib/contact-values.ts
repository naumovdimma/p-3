/** Общие правила показа нескольких телефонов/email одного контактного лица. */

export function normalizeContactValues(values: Array<string | null | undefined>): string[] {
  const out: string[] = [];
  values.forEach((value) => {
    const trimmed = (value || '').trim();
    if (trimmed && !out.includes(trimmed)) out.push(trimmed);
  });
  return out;
}

/**
 * Список значений карточки: сохранённый массив + скалярное значение старых
 * записей. Первое значение всегда основное.
 */
export function contactValuesList(primary?: string, list?: string[] | null): string[] {
  const merged = normalizeContactValues([primary, ...(Array.isArray(list) ? list : [])]);
  return merged;
}

export function primaryContactValue(primary?: string, list?: string[] | null): string | undefined {
  return contactValuesList(primary, list)[0];
}

export function extraContactValues(primary?: string, list?: string[] | null): string[] {
  return contactValuesList(primary, list).slice(1);
}

export function contactHref(value: string, kind: 'phone' | 'email'): string {
  if (kind === 'email') return `mailto:${value}`;
  const digits = value.replace(/[^\d+]/g, '');
  return `tel:${digits || value}`;
}
