/**
 * Шаблоны чек-листов монтажа по типам систем.
 *
 * Логика как в готовых решениях (Bitrix24 чек-листы задач, ServiceTitan job forms,
 * Odoo Field Service): набор пунктов — это справочник шаблонов, привязанный к типу
 * системы, а не захардкоженный список. При открытии этапа монтажа чек-лист
 * разворачивается из шаблонов по системам объекта + динамические пункты из
 * спецификации КП.
 */

import type { Project, ProjectSiteSystemKey } from '@/types/project';
import { systemChecklistKey } from '@/lib/system-catalog';
import { http } from './http-client';

export type ChecklistSystemKey =
  | 'base'
  | ProjectSiteSystemKey // fire | soue | alarm | video | access | rspi | channels | apu
  | 'comms';

export const CHECKLIST_SYSTEM_LABELS: Record<ChecklistSystemKey, string> = {
  base: 'Общие работы (любой монтаж)',
  fire: 'АПС — пожарная сигнализация',
  soue: 'СОУЭ — оповещение и управление эвакуацией',
  video: 'Видеонаблюдение',
  access: 'СКУД',
  alarm: 'ОС — охранная сигнализация',
  rspi: 'РСПИ / Система-112',
  comms: 'Каналы связи',
  channels: 'Каналы связи',
  apu: 'АПУ — аппаратура передачи уведомлений',
};

export const CHECKLIST_SYSTEM_ORDER: ChecklistSystemKey[] = [
  'base', 'fire', 'soue', 'alarm', 'video', 'access', 'rspi', 'comms', 'apu',
];

export interface ChecklistTemplateItem {
  id: string;
  title: string;
  /** Position in the selected checklist section (the API also returns this field). */
  sort_order?: number;
  /** Скрытые работы — пункт попадает в акт скрытых работ */
  hidden_works?: boolean;
  /** Требуется фотофиксация */
  requires_photo?: boolean;
  /** Требуется зафиксировать серийный номер */
  requires_serial?: boolean;
}

const item = (
  id: string,
  title: string,
  flags: Omit<ChecklistTemplateItem, 'id' | 'title'> = {},
): ChecklistTemplateItem => ({ id, title, ...flags });

export const DEFAULT_CHECKLIST_TEMPLATES: Record<ChecklistSystemKey, ChecklistTemplateItem[]> = {
  base: [
    item('base_1', 'Разметка мест установки оборудования', { requires_photo: true }),
    item('base_2', 'Прокладка кабельных линий', { hidden_works: true, requires_photo: true }),
    item('base_3', 'Монтаж оборудования на посадочные места'),
    item('base_4', 'Подключение и маркировка кабельных линий'),
    item('base_5', 'Замер сопротивления изоляции / шлейфов'),
    item('base_6', 'Уборка помещений после монтажа', { requires_photo: true }),
  ],
  fire: [
    item('fire_1', 'Монтаж приёмно-контрольного прибора (ППКП)', { requires_serial: true }),
    item('fire_2', 'Установка извещателей по проекту (шаг и зоны по СП 484)'),
    item('fire_3', 'Монтаж ручных пожарных извещателей на путях эвакуации'),
    item('fire_4', 'Проверка шлейфов на обрыв и КЗ'),
    item('fire_5', 'Пробный пуск: имитация срабатывания извещателя'),
  ],
  soue: [
    item('soue_1', 'Монтаж прибора управления оповещением', { requires_serial: true }),
    item('soue_2', 'Установка оповещателей (звуковых / речевых / световых)'),
    item('soue_3', 'Монтаж световых указателей «Выход»'),
    item('soue_4', 'Замер уровня звукового давления в зонах оповещения'),
    item('soue_5', 'Проверка запуска СОУЭ от АПС'),
  ],
  alarm: [
    item('alarm_1', 'Монтаж прибора охранной сигнализации', { requires_serial: true }),
    item('alarm_2', 'Установка объёмных и магнитоконтактных датчиков'),
    item('alarm_3', 'Монтаж клавиатуры / считывателя постановки на охрану'),
    item('alarm_4', 'Проверка зон на срабатывание и антисаботаж'),
  ],
  video: [
    item('video_1', 'Монтаж видеокамер и юстировка сюжетов', { requires_photo: true }),
    item('video_2', 'Монтаж видеорегистратора / сервера', { requires_serial: true }),
    item('video_3', 'Настройка записи, глубины архива и детекции'),
    item('video_4', 'Проверка изображения день/ночь по всем каналам'),
  ],
  access: [
    item('access_1', 'Монтаж контроллера доступа', { requires_serial: true }),
    item('access_2', 'Установка считывателей и замков (ЭМЗ / защёлки)'),
    item('access_3', 'Монтаж кнопок выхода и аварийного разблокирования'),
    item('access_4', 'Интеграция с АПС: разблокировка при пожаре'),
    item('access_5', 'Выдача и привязка карт / ключей доступа'),
  ],
  rspi: [
    item('rspi_1', 'Монтаж объектового оборудования РСПИ', { requires_serial: true }),
    item('rspi_2', 'Установка и ориентирование антенны, замер уровня сигнала'),
    item('rspi_3', 'Подключение РСПИ к ППКП (реле / интерфейс)'),
    item('rspi_4', 'Тестовая передача сигнала на пульт Системы-112', { requires_photo: true }),
    item('rspi_5', 'Проверка контроля канала и автономного питания'),
  ],
  comms: [
    item('comms_1', 'Монтаж коммуникационного шкафа / роутера', { requires_serial: true }),
    item('comms_2', 'Установка SIM / подключение проводного канала'),
    item('comms_3', 'Настройка VLAN / VPN и статических адресов'),
    item('comms_4', 'Проверка резервного канала (переключение)'),
  ],
  // В проектах используется ключ 'channels'; чек-лист ведётся в секции 'comms'.
  channels: [],
  apu: [
    item('apu_1', 'Монтаж аппаратуры передачи уведомлений (АПУ)', { requires_serial: true }),
    item('apu_2', 'Настройка основного и резервного каналов'),
    item('apu_3', 'Проверка прохождения сигнала на пульт'),
    item('apu_4', 'Проверка электропитания и резерва'),
  ],
};

/* ------------------------------ Хранилище ------------------------------ */

type Store = Partial<Record<ChecklistSystemKey, ChecklistTemplateItem[]>>;
type TemplateIds = Partial<Record<ChecklistSystemKey, number>>;
let store: Store = {};
let templateIds: TemplateIds = {};
const saveQueues = new Map<ChecklistSystemKey, Promise<void>>();
const listeners = new Set<() => void>();
function writeStore(next: Store) { store = next; listeners.forEach(l => l()); }

export function subscribeChecklistTemplates(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export const checklistTemplatesApi = {
  get(system: ChecklistSystemKey): ChecklistTemplateItem[] {
    return store[system] ?? DEFAULT_CHECKLIST_TEMPLATES[system];
  },
  all(): Record<ChecklistSystemKey, ChecklistTemplateItem[]> {
    return CHECKLIST_SYSTEM_ORDER.reduce((acc, key) => {
      acc[key] = store[key] ?? DEFAULT_CHECKLIST_TEMPLATES[key];
      return acc;
    }, {} as Record<ChecklistSystemKey, ChecklistTemplateItem[]>);
  },
  async save(system: ChecklistSystemKey, items: ChecklistTemplateItem[]): Promise<void> {
    const previous = store[system];
    writeStore({ ...store, [system]: items });
    const previousSave = saveQueues.get(system) ?? Promise.resolve();
    const currentSave = previousSave.catch(() => undefined).then(async () => {
      try {
        const saved = await http.post<{ id: number }>('/checklist-template/upsert', {
          name: CHECKLIST_SYSTEM_LABELS[system], system, status: 'draft', items,
        });
        templateIds = { ...templateIds, [system]: saved.id };
      } catch (error) {
        // Do not overwrite a newer optimistic edit when an older request fails.
        if (store[system] === items) {
          const next = { ...store };
          if (previous) next[system] = previous; else delete next[system];
          writeStore(next);
        }
        throw error;
      }
    });
    saveQueues.set(system, currentSave);
    try { await currentSave; } finally {
      if (saveQueues.get(system) === currentSave) saveQueues.delete(system);
    }
  },
  async reset(system: ChecklistSystemKey): Promise<void> {
    const id = templateIds[system];
    if (id) await http.delete(`/checklist-template/${id}`);
    const next = { ...store }; delete next[system]; writeStore(next);
    const ids = { ...templateIds }; delete ids[system]; templateIds = ids;
  },
  isCustomized(system: ChecklistSystemKey) {
    return !!store[system];
  },
  async load(): Promise<void> {
    const rows = await http.get<Array<{ id: number; system: ChecklistSystemKey; items?: ChecklistTemplateItem[] }>>('/checklist-template');
    const next: Store = {};
    const ids: TemplateIds = {};
    // The API orders newest first; ignore legacy duplicate templates per system.
    rows.forEach(row => {
      if (next[row.system]) return;
      next[row.system] = (row.items ?? []).map(item => ({ ...item, id: String(item.id) }));
      ids[row.system] = row.id;
    });
    templateIds = ids;
    writeStore(next);
  },
};

/* --------------------------- Сборка чек-листа --------------------------- */

export interface ChecklistSection {
  system: ChecklistSystemKey;
  label: string;
  items: ChecklistTemplateItem[];
}

const EQUIPMENT_HINTS: { match: RegExp; system: ChecklistSystemKey }[] = [
  { match: /рспи|система-?112|радиокан/i, system: 'rspi' },
  { match: /роутер|sim|сим|модем|коммутатор|канал связи/i, system: 'comms' },
  { match: /камер|видеорег|nvr|dvr/i, system: 'video' },
  { match: /скуд|считыват|замок|турникет|контроллер доступа/i, system: 'access' },
  { match: /оповещат|соуэ|сирена|речев/i, system: 'soue' },
  { match: /охранн|объёмн|объемн|магнитоконтакт/i, system: 'alarm' },
  { match: /пожарн|извещат|ппкп|апс|дымов/i, system: 'fire' },
];

/** Определяет активные системы проекта: адреса + подсказки из спецификации. */
export function detectProjectSystems(project: Project): ChecklistSystemKey[] {
  const found = new Set<ChecklistSystemKey>();
  (project.sites ?? []).forEach(site => (site.systems ?? []).forEach(s => {
    const key = systemChecklistKey(s) as ChecklistSystemKey;
    if (key !== 'channels') found.add(key);
  }));
  (project.supply?.equipment_list ?? []).forEach(e => {
    EQUIPMENT_HINTS.forEach(h => {
      if (h.match.test(e.name)) found.add(h.system);
    });
  });
  return CHECKLIST_SYSTEM_ORDER.filter(k => k !== 'base' && found.has(k));
}

/**
 * Разворачивает чек-лист монтажа для проекта: общий блок + блоки по системам.
 * Пункты идентифицируются по названию (совместимо с уже сохранёнными отметками).
 */
export function buildProjectChecklist(project: Project): ChecklistSection[] {
  const systems = detectProjectSystems(project);
  const keys: ChecklistSystemKey[] = ['base', ...systems];
  return keys
    .map(system => ({
      system,
      label: CHECKLIST_SYSTEM_LABELS[system],
      items: checklistTemplatesApi.get(system),
    }))
    .filter(s => s.items.length > 0);
}

export function flattenChecklist(sections: ChecklistSection[]): ChecklistTemplateItem[] {
  return sections.flatMap(s => s.items);
}
