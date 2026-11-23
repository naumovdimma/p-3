/**
 * Разделы (блоки) КП по системам.
 *
 * Блок — это не инженерная система и не категория прайса, а заголовок раздела
 * в таблице КП. Один блок может собирать несколько категорий прайса, а позицию
 * всегда можно перенести в другой блок вручную. Заголовки по умолчанию можно
 * переопределить в конкретном КП (sales.cp_section_titles).
 */
export type CpSectionKey = 'rso' | 'rspi' | 'channels' | 'maintenance' | 'other';

export interface CpSectionEntry {
  key: CpSectionKey;
  /** Заголовок раздела по умолчанию — в таблице КП и в документах. */
  title: string;
  /** Категории прайса, которые по умолчанию попадают в раздел. */
  categories: string[];
}

/** Порядок разделов в КП: РСО → РСПИ → каналы связи → ТО → прочее. */
export const CP_SECTIONS: CpSectionEntry[] = [
  {
    key: 'rso',
    title: 'Сопряжение ОСО с РСО',
    categories: ['price-integration', 'price-design'],
  },
  {
    key: 'rspi',
    title: 'Подключение ОСПИ к ЦАСПИ',
    categories: [],
  },
  {
    key: 'channels',
    title: 'Организация каналов связи',
    categories: ['price-channels'],
  },
  {
    key: 'maintenance',
    title: 'Техническое обслуживание',
    categories: ['price-maintenance'],
  },
  {
    key: 'other',
    title: 'Прочие работы и оборудование',
    categories: ['price-equipment', 'price-installation', 'price-from-cp'],
  },
];

/** Раздел для новых и восстановленных позиций без явного блока. */
export const DEFAULT_CP_SECTION: CpSectionKey = 'other';

const BY_KEY = new Map(CP_SECTIONS.map((section) => [section.key, section]));
const ORDER = new Map(CP_SECTIONS.map((section, index) => [section.key as string, index]));

export function isCpSectionKey(value: unknown): value is CpSectionKey {
  return typeof value === 'string' && BY_KEY.has(value as CpSectionKey);
}

/** Приводит сохранённый блок к известному ключу. */
export function normalizeCpSection(value: unknown): CpSectionKey {
  return isCpSectionKey(value) ? value : DEFAULT_CP_SECTION;
}

export function cpSectionTitle(key: string, titles?: Record<string, string> | null): string {
  const custom = titles?.[key]?.trim();
  if (custom) return custom;
  return BY_KEY.get(key as CpSectionKey)?.title ?? BY_KEY.get(DEFAULT_CP_SECTION)!.title;
}

/** Категория прайса задаёт блок по умолчанию; всё неизвестное идёт в «прочее». */
export function sectionForCategory(category?: string | null): CpSectionKey {
  if (!category) return DEFAULT_CP_SECTION;
  const found = CP_SECTIONS.find((section) => section.categories.includes(category));
  return found?.key ?? DEFAULT_CP_SECTION;
}

export function sortSectionKeys(keys: string[]): CpSectionKey[] {
  return [...new Set(keys)]
    .map(normalizeCpSection)
    .sort((a, b) => (ORDER.get(a) ?? 0) - (ORDER.get(b) ?? 0));
}

export interface CpSectionRow {
  section?: string;
  isMonthly: boolean;
  total: number;
}

export interface CpSectionGroup<T extends CpSectionRow> {
  key: CpSectionKey;
  title: string;
  oneTime: T[];
  monthly: T[];
  oneTimeTotal: number;
  monthlyTotal: number;
}

const roundMoney = (value: number) => Math.round(value * 100) / 100;

/**
 * Делит позиции на блоки. Пустые блоки не возвращаются, порядок фиксированный,
 * поэтому одна и та же КП выглядит одинаково в конструкторе и в документах.
 */
export function groupLinesBySection<T extends CpSectionRow>(
  rows: T[],
  titles?: Record<string, string> | null,
): CpSectionGroup<T>[] {
  const groups = new Map<CpSectionKey, CpSectionGroup<T>>();
  for (const row of rows) {
    const key = normalizeCpSection(row.section);
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        title: cpSectionTitle(key, titles),
        oneTime: [],
        monthly: [],
        oneTimeTotal: 0,
        monthlyTotal: 0,
      };
      groups.set(key, group);
    }
    if (row.isMonthly) {
      group.monthly.push(row);
      group.monthlyTotal = roundMoney(group.monthlyTotal + row.total);
    } else {
      group.oneTime.push(row);
      group.oneTimeTotal = roundMoney(group.oneTimeTotal + row.total);
    }
  }
  return [...groups.values()].sort((a, b) => (ORDER.get(a.key) ?? 0) - (ORDER.get(b.key) ?? 0));
}
