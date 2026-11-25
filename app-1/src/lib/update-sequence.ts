/**
 * Отсекает ответы на устаревшие сохранения. Пока запрос был в пути,
 * пользователь мог изменить те же поля ещё раз — ответ на старый запрос не
 * должен откатывать введённое значение.
 */
export interface LatestResponseGuard {
  /** Номер нового сохранения; вызывается перед отправкой запроса. */
  next(): number;
  /** true, если после этого сохранения новых не было. */
  isLatest(token: number): boolean;
}

export function createLatestResponseGuard(): LatestResponseGuard {
  let latest = 0;
  return {
    next: () => {
      latest += 1;
      return latest;
    },
    isLatest: (token) => token === latest,
  };
}
