import type { ProjectSiteSystemKey } from '@/types/project';

/**
 * Единый справочник инженерных систем CRM.
 *
 * Здесь перечислены только те системы, которые уже используются в интерфейсе
 * (проекты, паспорта объектов, ТО, чек-листы монтажа). Новые системы
 * добавляются после согласования перечня с заказчиком — без локальных
 * дублирующих списков в компонентах.
 */
export interface SystemCatalogEntry {
  key: ProjectSiteSystemKey;
  /** Полная подпись для форм и карточек */
  label: string;
  /** Компактная подпись для чипов и таблиц */
  short: string;
  /** Ключ чек-листа монтажа, если для системы он отличается */
  checklistKey?: 'comms';
}

export const SYSTEM_CATALOG: SystemCatalogEntry[] = [
  { key: 'fire', label: 'АПС — пожарная сигнализация', short: 'АПС' },
  { key: 'soue', label: 'СОУЭ — оповещение и управление эвакуацией', short: 'СОУЭ' },
  { key: 'alarm', label: 'ОС — охранная сигнализация', short: 'ОС' },
  { key: 'video', label: 'Видеонаблюдение', short: 'Видеонаблюдение' },
  { key: 'access', label: 'СКУД — контроль доступа', short: 'СКУД' },
  { key: 'rspi', label: 'РСПИ / Система-112', short: 'РСПИ' },
  { key: 'channels', label: 'Каналы связи', short: 'Каналы связи', checklistKey: 'comms' },
  { key: 'apu', label: 'АПУ — аппаратура передачи уведомлений', short: 'АПУ' },
];

export const SYSTEM_KEYS: ProjectSiteSystemKey[] = SYSTEM_CATALOG.map((entry) => entry.key);

const BY_KEY = new Map(SYSTEM_CATALOG.map((entry) => [entry.key, entry]));

/** Подписи прошлых версий интерфейса и данные из старых записей. */
const LEGACY_LABELS: Record<string, ProjectSiteSystemKey> = {
  'апс': 'fire',
  'пожарная сигнализация': 'fire',
  'спс': 'fire',
  'соуэ': 'soue',
  'оповещение': 'soue',
  'ос': 'alarm',
  'охранная сигнализация': 'alarm',
  'видеонаблюдение': 'video',
  'видео': 'video',
  'скуд': 'access',
  'контроль доступа': 'access',
  'рспи': 'rspi',
  'рспи / 112': 'rspi',
  'рспи / система-112': 'rspi',
  'система-112': 'rspi',
  'каналы связи': 'channels',
  'апу': 'apu',
};

export function isSystemKey(value: string): value is ProjectSiteSystemKey {
  return BY_KEY.has(value as ProjectSiteSystemKey);
}

/** Приводит ключ или старую подпись к ключу справочника. */
export function normalizeSystemKey(value: string): ProjectSiteSystemKey | undefined {
  const raw = (value || '').trim();
  if (!raw) return undefined;
  if (isSystemKey(raw)) return raw;
  return LEGACY_LABELS[raw.toLowerCase()];
}

export function normalizeSystemKeys(values: unknown): ProjectSiteSystemKey[] {
  if (!Array.isArray(values)) return [];
  const out: ProjectSiteSystemKey[] = [];
  values.forEach((value) => {
    if (typeof value !== 'string') return;
    const key = normalizeSystemKey(value);
    if (key && !out.includes(key)) out.push(key);
  });
  return out;
}

export function systemEntry(key: string): SystemCatalogEntry | undefined {
  return isSystemKey(key) ? BY_KEY.get(key) : undefined;
}

export function systemLabel(key: string): string {
  return systemEntry(key)?.label ?? key;
}

export function systemShortLabel(key: string): string {
  return systemEntry(key)?.short ?? key;
}

export function systemChecklistKey(key: string): string {
  return systemEntry(key)?.checklistKey ?? key;
}

/** Упорядочивает ключи по справочнику; неизвестные сохраняет в конце. */
export function sortSystemKeys(keys: string[]): string[] {
  const order = new Map(SYSTEM_KEYS.map((key, index) => [key as string, index]));
  return [...keys].sort((a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999));
}
