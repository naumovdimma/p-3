/** Общие правила показа нескольких телефонов/email одного контактного лица. */

export function normalizeContactValues(values: Array<string | null | undefined>): string[] {
  const out: string[] = [];
  values.forEach((value) => {
    const trimmed = (value || '').trim();
    if (trimmed && !out.includes(trimmed)) out.push(trimmed);
  });
  return out;
}

// Должен совпадать с серверной проверкой: разделители вроде `;` внутри
// локальной части недопустимы, иначе сервер отклонит всю карточку.
const EMAIL_PATTERN = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

/**
 * Приводит email к чистому адресу. В старых импортированных записях встречается
 * формат вида `"адрес" <адрес>` — из него нужно взять сам адрес, иначе сервер
 * считает email некорректным и блокирует сохранение всей карточки.
 */
export function normalizeEmailValue(value?: string | null): string {
  let trimmed = (value || '').trim();
  if (!trimmed) return '';
  const angle = trimmed.match(/<([^<>]+)>/);
  if (angle) trimmed = angle[1].trim();
  trimmed = trimmed.replace(/^["'\s]+|["'\s]+$/g, '');
  if (/\s/.test(trimmed)) {
    const token = trimmed
      .split(/\s+/)
      .map(part => part.replace(/^["']+|["']+$/g, ''))
      .find(part => EMAIL_PATTERN.test(part));
    if (token) trimmed = token;
  }
  return trimmed;
}

export function isValidEmailValue(value?: string | null): boolean {
  const normalized = normalizeEmailValue(value);
  return !normalized || EMAIL_PATTERN.test(normalized);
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
