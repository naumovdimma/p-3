/**
 * Извлекает понятное сообщение из ошибки API. Сервер отвечает JSON вида
 * `{ errors: { field: ['текст'] } }`, а HTTP-клиент заворачивает тело в Error.
 */
export function apiErrorMessage(error: unknown, fallback = 'Ошибка сохранения'): string {
  const raw = error instanceof Error ? error.message : '';
  const objectStart = raw.indexOf('{');
  const arrayStart = raw.indexOf('[');
  const candidates = [objectStart, arrayStart].filter(index => index >= 0);
  const start = candidates.length > 0 ? Math.min(...candidates) : -1;
  if (start >= 0) {
    try {
      const parsed = JSON.parse(raw.slice(start)) as
        | { errors?: Record<string, string[]>; message?: string }
        | Array<{ field?: string; message?: string }>;
      if (Array.isArray(parsed)) {
        const messages = parsed.map(item => item?.message).filter(Boolean) as string[];
        return messages.length > 0 ? messages.join(' ') : fallback;
      }
      if (parsed.errors) {
        const messages = Object.values(parsed.errors).flat().filter(Boolean);
        if (messages.length > 0) return messages.join(' ');
      }
      if (parsed.message) return parsed.message;
    } catch {
      // not a JSON body — fall through to the generic message
    }
  }
  return fallback;
}
