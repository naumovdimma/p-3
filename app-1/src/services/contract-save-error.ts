const RETRY_SAFE_SAVE_MESSAGE = 'Не удалось подтвердить сохранение договора. Сохранение могло пройти; повторная отправка того же договора защищена от дубликатов.';

/** Give users actionable, non-sensitive feedback without exposing raw server responses. */
export function contractSaveErrorMessage(error: unknown, saveStarted: boolean): string {
  const message = error instanceof Error ? error.message : '';
  const status = message.match(/\bAPI\s+(\d{3}):/i)?.[1];

  if (status === '401') {
    return 'Сессия истекла. Войдите в CRM заново и повторите сохранение.';
  }
  if (status === '403') {
    return 'Недостаточно прав для сохранения договора. Попросите администратора проверить роль доступа.';
  }
  if (status === '413') {
    return 'Файлы договора слишком большие для загрузки. Проверьте размер PDF и Word.';
  }
  if (status === '409') {
    return 'Сервер обнаружил конфликт предыдущей попытки. Сначала проверьте документы в карточке, затем повторите сохранение.';
  }
  if (status === '400' || status === '422') {
    return 'Сервер отклонил файлы договора. Проверьте формат PDF/Word и заполнение договора.';
  }
  if (message.includes('Бэкенд недоступен')) {
    return 'Бэкенд временно недоступен. Договор не отправлен — попробуйте позже.';
  }
  if (!saveStarted) {
    return 'Не удалось сформировать файлы договора. Проверьте заполнение и повторите попытку.';
  }
  return RETRY_SAFE_SAVE_MESSAGE;
}

/** Single-file contract uploads are not idempotent, so never advise blind retries. */
export function contractFileUploadErrorMessage(error: unknown, fileName: string): string {
  const message = error instanceof Error ? error.message : '';
  const status = message.match(/\bAPI\s+(\d{3}):/i)?.[1];

  if (status === '401') {
    return 'Сессия истекла. Войдите в CRM заново и загрузите договор.';
  }
  if (status === '403') {
    return 'Недостаточно прав для загрузки договора. Попросите администратора проверить роль доступа.';
  }
  if (status === '413') {
    return 'Файл договора слишком большой для загрузки.';
  }
  if (status === '400' || status === '422') {
    return 'Сервер отклонил файл договора. Проверьте формат и попробуйте ещё раз.';
  }
  if (message.includes('Бэкенд недоступен')) {
    return 'Бэкенд временно недоступен. Договор не отправлен — попробуйте позже.';
  }
  return `Не удалось подтвердить загрузку «${fileName}». Сначала проверьте документы в карточке, чтобы не загрузить дубликат.`;
}
