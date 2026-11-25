/**
 * Период предоставления услуг в КП.
 *
 * Период — это календарная дата, которую менеджер задаёт вручную по каждой
 * позиции. Одинаковые даты внутри одного адреса, раздела и типа позиций
 * (разовые/ежемесячные) печатаются одной объединённой ячейкой. Даты не
 * суммируются: если в группе встретились разные даты, печатается более
 * поздняя, но объединения при этом не происходит.
 */

/** Подпись периода, когда дата ещё не задана (старые КП). */
export const CP_PERIOD_FALLBACK = '40 р.дн.';
/** Подпись ежемесячной позиции без даты (старые КП). */
export const CP_MONTHLY_PERIOD_FALLBACK = '1 мес.';

const PERIOD_ISO = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * Храним только корректный календарный день `YYYY-MM-DD`. Значения с битым
 * годом (например, `0023-12-12`) отбрасываются, чтобы опечатка не попала в КП.
 */
export function normalizePeriodDate(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const match = PERIOD_ISO.exec(value.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    return undefined;
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/** Дата периода в печатном виде `дд.мм.гггг` либо запасная подпись. */
export function formatPeriodDate(value: unknown, fallback = ''): string {
  const iso = normalizePeriodDate(value);
  if (!iso) return fallback;
  const [year, month, day] = iso.split('-');
  return `${day}.${month}.${year}`;
}

export interface CpPeriodRow {
  /** Дата периода, заданная вручную в конструкторе. */
  periodDate?: string;
  /** Адрес, к которому относится позиция: считаем и объединяем по адресу. */
  siteId?: string;
}

/** Собственная дата позиции важнее общего срока исполнения заказа. */
export function resolvePeriodDate(
  row: Pick<CpPeriodRow, 'periodDate'> | undefined,
  fallbackDate?: unknown,
): string | undefined {
  return normalizePeriodDate(row?.periodDate) ?? normalizePeriodDate(fallbackDate);
}

export interface CpPeriodCell {
  /** Дата периода (`YYYY-MM-DD`), если она известна. */
  date?: string;
  /** Что печатать в ячейке: дата или запасная подпись. */
  label: string;
  /** Сколько строк покрывает ячейка (1 — обычная ячейка). */
  span: number;
  /** Строка попадает внутрь объединённой ячейки предыдущей строки. */
  covered: boolean;
}

/**
 * Порядок строк в документе: адреса идут в порядке появления, внутри адреса —
 * по возрастанию даты, позиции без даты уходят в конец. Так одинаковые даты
 * оказываются рядом и могут быть напечатаны одной ячейкой.
 */
export function sortRowsByPeriod<T extends CpPeriodRow>(rows: T[], fallbackDate?: unknown): T[] {
  const addressOrder = new Map<string, number>();
  rows.forEach((row) => {
    const key = row.siteId ?? '';
    if (!addressOrder.has(key)) addressOrder.set(key, addressOrder.size);
  });
  return rows
    .map((row, index) => ({ row, index }))
    .sort((left, right) => {
      const leftAddress = addressOrder.get(left.row.siteId ?? '') ?? 0;
      const rightAddress = addressOrder.get(right.row.siteId ?? '') ?? 0;
      if (leftAddress !== rightAddress) return leftAddress - rightAddress;
      const leftDate = resolvePeriodDate(left.row, fallbackDate) ?? '';
      const rightDate = resolvePeriodDate(right.row, fallbackDate) ?? '';
      if (leftDate === rightDate) return left.index - right.index;
      if (!leftDate) return 1;
      if (!rightDate) return -1;
      return leftDate < rightDate ? -1 : 1;
    })
    .map((entry) => entry.row);
}

/**
 * Ячейки периода для уже упорядоченных строк. Объединяем только одинаковые
 * непустые даты одного адреса; пустые даты и разные адреса остаются раздельными.
 */
export function buildPeriodCells(
  rows: CpPeriodRow[],
  options: { fallbackDate?: unknown; merge?: boolean; fallbackLabel?: string } = {},
): CpPeriodCell[] {
  const { fallbackDate, merge = true, fallbackLabel = '' } = options;
  const cells: CpPeriodCell[] = [];
  let index = 0;
  while (index < rows.length) {
    const date = resolvePeriodDate(rows[index], fallbackDate);
    const siteId = rows[index].siteId ?? '';
    let end = index + 1;
    if (merge && date) {
      while (
        end < rows.length
        && (rows[end].siteId ?? '') === siteId
        && resolvePeriodDate(rows[end], fallbackDate) === date
      ) {
        end += 1;
      }
    }
    const run = rows.slice(index, end);
    cells.push({
      date,
      label: formatPeriodDate(date, fallbackLabel),
      span: run.length,
      covered: false,
    });
    for (let offset = 1; offset < run.length; offset += 1) {
      cells.push({ date, label: formatPeriodDate(date, fallbackLabel), span: 1, covered: true });
    }
    index = end;
  }
  return cells;
}
