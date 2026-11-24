import type { CPTextBlock, CPTextBlockKind, Project, ProjectSiteSystemKey } from '@/types/project';
import { isSystemKey, normalizeSystemKeys, systemShortLabel } from './system-catalog';

/**
 * Текстовые блоки итогового КП: верхняя надпись (вступление и заголовок
 * таблицы), служебная строка, нижние примечания и подписи итогов.
 *
 * Типовые фразы приходят из справочника ниже. Часть фраз привязана к системе
 * проекта: пока система не выбрана, фраза не попадает в документ. Правки и
 * свои фразы хранятся только в конкретном КП (`sales.cp_text_blocks`).
 */

const RSO_INTRO =
  'Общество с ограниченной ответственностью «Р-3 Груп» готова выполнить работы по организации сопряжения ОСО с региональной системой оповещения (РСО) для своевременного доведения информации и сигналов оповещения в автоматизированном режиме до населения города Москвы об угрозе возникновения или возникновении чрезвычайных ситуаций природного и техногенного характера.';

const GENERIC_INTRO =
  'Компания готова выполнить работы по монтажу, настройке и техническому обслуживанию систем на объекте Заказчика в соответствии с перечнем позиций ниже.';

const RSO_TITLE = 'СОПРЯЖЕНИЕ через АПУ РСО (VPN канал основной + резервный)';
const GENERIC_TITLE = 'Коммерческое предложение на работы и оборудование';

const NOTE_RSO_CONTRACT =
  'При выполнении работ по сопряжению с РСО в соответствии с регламентом ГБУ "Система 112" следует учитывать, что при подаче заявки на подключение объекта к РСО г. Москвы необходимо предоставить копию договора на тех.обслуживание системы сопряжения и предоставление канала связи.';
const NOTE_ESTIMATE =
  'Коммерческое предложение является ориентировочным, и может быть уточнено после проведения обследования на Объекте Заказчика.';
const NOTE_VISIT =
  'В соответствие с регламентом ГБУ "Система 112" выезд специалиста для проверки работоспособности системы оповещения населения г. Москвы оплачивает Заказчик сопряжения.';
const NOTE_VALIDITY = 'Срок действия коммерческого предложения 1 месяц.';
const NOTE_TAX = 'Сумма и налоговый режим определяются реквизитами выбранного юр. лица.';

const TOTAL_ONE_TIME =
  'ВСЕГО, единоразово за АПУ РСО + организация VPN-канала за 1 объект, в т.ч. НДС 5%';
const TOTAL_MONTHLY =
  'ВСЕГО, ежемесячно за ТО АПУ + предоставление каналов связи за 1 объект, в т.ч. НДС 5%';

const DOC_TITLE = 'КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ';

const KINDS: CPTextBlockKind[] = ['docTitle', 'intro', 'tableTitle', 'scope', 'note', 'total'];

/** Все системы, выбранные хотя бы на одном адресе проекта. */
export function projectSystemKeys(project: Project): ProjectSiteSystemKey[] {
  const keys: ProjectSiteSystemKey[] = [];
  (project.sites ?? []).forEach((site) => {
    normalizeSystemKeys(site.systems).forEach((key) => {
      if (!keys.includes(key)) keys.push(key);
    });
  });
  return keys;
}

/** Пока системы не заполнены, типовые фразы не скрываем (совместимость). */
function systemAllowed(system: ProjectSiteSystemKey | undefined, systems: ProjectSiteSystemKey[]): boolean {
  if (!system) return true;
  if (systems.length === 0) return true;
  return systems.includes(system);
}

/** Типовой набор фраз; вступление и заголовок зависят от систем проекта. */
export function defaultCpTextBlocks(systems: ProjectSiteSystemKey[] = []): CPTextBlock[] {
  const rso = systemAllowed('rspi', systems);
  return [
    { id: 'doc-title', kind: 'docTitle', text: DOC_TITLE, enabled: true },
    { id: 'intro-main', kind: 'intro', text: rso ? RSO_INTRO : GENERIC_INTRO, enabled: true },
    { id: 'table-title', kind: 'tableTitle', text: rso ? RSO_TITLE : GENERIC_TITLE, enabled: true },
    { id: 'scope-main', kind: 'scope', text: 'Стоимость работ включает в себя:', enabled: true },
    {
      id: 'note-rso-contract',
      kind: 'note',
      system: 'rspi',
      text: NOTE_RSO_CONTRACT,
      enabled: systemAllowed('rspi', systems),
    },
    { id: 'note-estimate', kind: 'note', text: NOTE_ESTIMATE, enabled: true },
    {
      id: 'note-visit',
      kind: 'note',
      system: 'soue',
      text: NOTE_VISIT,
      enabled: systemAllowed('soue', systems),
    },
    { id: 'note-validity', kind: 'note', text: NOTE_VALIDITY, enabled: true },
    { id: 'note-tax', kind: 'note', text: NOTE_TAX, enabled: true },
    { id: 'total-one-time', kind: 'total', text: TOTAL_ONE_TIME, enabled: true },
    { id: 'total-monthly', kind: 'total', text: TOTAL_MONTHLY, enabled: true },
  ];
}

/** Приводит сохранённый список к валидным блокам, отбрасывая мусор. */
export function normalizeCpTextBlocks(value: unknown): CPTextBlock[] {
  if (!Array.isArray(value)) return [];
  const out: CPTextBlock[] = [];
  const used = new Set<string>();
  value.forEach((raw) => {
    if (!raw || typeof raw !== 'object') return;
    const entry = raw as Partial<CPTextBlock>;
    if (typeof entry.id !== 'string' || !entry.id.trim()) return;
    if (!KINDS.includes(entry.kind as CPTextBlockKind)) return;
    if (used.has(entry.id)) return;
    used.add(entry.id);
    out.push({
      id: entry.id,
      kind: entry.kind as CPTextBlockKind,
      text: typeof entry.text === 'string' ? entry.text : '',
      system: typeof entry.system === 'string' && isSystemKey(entry.system) ? entry.system : undefined,
      enabled: entry.enabled !== false,
      custom: entry.custom === true,
    });
  });
  return out;
}

/**
 * Собирает рабочий список: типовые фразы с сохранёнными правками плюс свои
 * фразы пользователя. Типовые фразы, добавленные в справочник позже, тоже
 * попадут в КП.
 */
export function resolveCpTextBlocks(saved: unknown, systems: ProjectSiteSystemKey[] = []): CPTextBlock[] {
  const defaults = defaultCpTextBlocks(systems);
  const savedBlocks = normalizeCpTextBlocks(saved);
  const savedById = new Map(savedBlocks.map((block) => [block.id, block]));
  const defaultIds = new Set(defaults.map((block) => block.id));

  const merged = defaults.map((block) => {
    const override = savedById.get(block.id);
    if (!override) return block;
    const overrideText = block.kind === 'tableTitle'
      ? stripTableTitleRecipient(override.text)
      : override.text;
    return {
      ...block,
      text: overrideText.trim() ? overrideText : block.text,
      enabled: override.enabled,
      system: override.system ?? block.system,
    };
  });

  const custom = savedBlocks.filter((block) => !defaultIds.has(block.id));
  return [...merged, ...custom];
}

/** Готовый набор текстов для документов конкретного проекта. */
export function cpTextBlocksForProject(project: Project): CPTextBlock[] {
  return resolveCpTextBlocks(project.sales.cp_text_blocks, projectSystemKeys(project));
}

let customSequence = 0;

/** Новая своя фраза выбранного вида. */
export function createCustomTextBlock(kind: Extract<CPTextBlockKind, 'intro' | 'note'>): CPTextBlock {
  customSequence += 1;
  return {
    id: `custom-${Date.now().toString(36)}-${customSequence}`,
    kind,
    text: '',
    enabled: true,
    custom: true,
  };
}

export interface CpTextValues {
  client?: string;
  contact?: string;
  contactPhone?: string;
  contactEmail?: string;
}

/** Подставляет реквизиты в шаблон фразы; пустой клиент убирает хвост «—». */
export function applyCpTextPlaceholders(text: string, values: CpTextValues = {}): string {
  const client = (values.client ?? '').trim();
  const contact = (values.contact ?? '').trim();
  let out = text
    .replace(/\{client\}/g, client)
    .replace(/\{contactPhone\}/g, (values.contactPhone ?? '').trim())
    .replace(/\{contactEmail\}/g, (values.contactEmail ?? '').trim())
    .replace(/\{contact\}/g, contact)
    .trim();
  if (!client) out = out.replace(/\s*[—-]\s*$/, '').trim();
  return out;
}

/** Убирает хвост «— {client}» из сохранённого заголовка таблицы. */
export function stripTableTitleRecipient(text: string): string {
  return text
    .replace(/\s*[—–-]\s*\{\s*(?:client|contact|contactPhone|contactEmail)\s*\}\s*$/i, '')
    .trim();
}

function enabledBlocks(blocks: CPTextBlock[], kind: CPTextBlockKind): CPTextBlock[] {
  return blocks.filter((block) => block.kind === kind && block.enabled && block.text.trim());
}

/** Вступление: все включённые абзацы сверху документа. */
export function composeCpIntro(blocks: CPTextBlock[], values?: CpTextValues): string {
  return enabledBlocks(blocks, 'intro')
    .map((block) => applyCpTextPlaceholders(block.text, values))
    .filter(Boolean)
    .join('\n\n');
}

/** Крупный заголовок документа («Коммерческое предложение»). */
export function composeCpDocTitle(blocks: CPTextBlock[], values?: CpTextValues): string {
  const block = enabledBlocks(blocks, 'docTitle')[0];
  return block ? applyCpTextPlaceholders(block.text, values) : '';
}

/** Заголовок таблицы: первая включённая фраза вида tableTitle. */
export function composeCpTableTitle(blocks: CPTextBlock[], values?: CpTextValues): string {
  const block = enabledBlocks(blocks, 'tableTitle')[0];
  return block ? applyCpTextPlaceholders(block.text, values) : '';
}

/** Служебная строка перед таблицей (Excel). */
export function composeCpScope(blocks: CPTextBlock[], values?: CpTextValues): string {
  const block = enabledBlocks(blocks, 'scope')[0];
  return block ? applyCpTextPlaceholders(block.text, values) : '';
}

/** Нижние примечания в заданном порядке. */
export function composeCpNotes(blocks: CPTextBlock[], values?: CpTextValues): string[] {
  return enabledBlocks(blocks, 'note')
    .map((block) => applyCpTextPlaceholders(block.text, values))
    .filter(Boolean);
}

/** Подпись итоговой строки по ключу фразы. */
export function cpTotalLabel(blocks: CPTextBlock[], id: string, fallback: string, values?: CpTextValues): string {
  const block = blocks.find((entry) => entry.id === id && entry.enabled);
  const text = block?.text.trim() ? block.text : fallback;
  return applyCpTextPlaceholders(text, values);
}

/** Подпись системы для редактора текстов. */
export function cpTextBlockSystemLabel(system?: ProjectSiteSystemKey): string {
  return system ? systemShortLabel(system) : 'Общая фраза';
}

/** Полный типовой текст итоговых строк — для подстановки в генераторах. */
export const CP_TOTAL_FALLBACKS = {
  oneTime: TOTAL_ONE_TIME,
  monthly: TOTAL_MONTHLY,
} as const;
