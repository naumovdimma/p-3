/**
 * Сохранение сформированных файлов КП в карточку проекта.
 *
 * Загрузка идёт через превью-прокси, поэтому ответ может потеряться уже после
 * того, как сервер создал запись файла (перезапуск бэкенда, обрыв соединения).
 * В этом случае ошибка загрузки не должна выбрасывать готовое КП: проверяем,
 * не сохранён ли файл на сервере, и повторяем попытку один раз.
 */

export type CpFileSaveResult = 'uploaded' | 'recovered';

export interface CpFileSaveOptions {
  /** Одна попытка загрузки файла. */
  upload: () => Promise<unknown>;
  /** Проверка, что файл уже есть в карточке проекта. */
  exists: () => Promise<boolean>;
  /** Пауза перед проверкой и повтором; по умолчанию 700 мс. */
  pause?: (ms: number) => Promise<void>;
}

const RETRY_DELAY_MS = 700;
const ATTEMPTS = 2;

const defaultPause = (ms: number): Promise<void> =>
  new Promise((resolve) => globalThis.setTimeout(resolve, ms));

async function safeExists(exists: () => Promise<boolean>): Promise<boolean> {
  try {
    return await exists();
  } catch {
    return false;
  }
}

export async function saveCpFile({
  upload,
  exists,
  pause = defaultPause,
}: CpFileSaveOptions): Promise<CpFileSaveResult> {
  let lastError: unknown;

  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    try {
      await upload();
      return 'uploaded';
    } catch (error) {
      lastError = error;
      // Сервер мог сохранить файл, но ответ до браузера не дошёл.
      await pause(RETRY_DELAY_MS);
      if (await safeExists(exists)) return 'recovered';
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Не удалось сохранить файл');
}
