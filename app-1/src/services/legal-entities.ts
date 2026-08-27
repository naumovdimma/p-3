// ── Справочник юр. лиц и реквизитов для документов ──
// Данные используются в КП, договорах, счетах и прочих бланках.

import { R3_COMPANY } from './pdf/r3-cp-layout';

export interface LegalEntity {
  id: string;
  /** Краткое наименование, как в шапке бланка: ООО «Р-3 ГРУП» */
  name: string;
  /** Полное наименование для договоров */
  full_name?: string;
  inn: string;
  kpp?: string;
  ogrn?: string;
  /** Юридический адрес одной строкой */
  address?: string;
  phone?: string;
  email?: string;
  bank_name?: string;
  bik?: string;
  account?: string;
  corr_account?: string;
  signer_title?: string;
  signer_name?: string;
  /** Например: «плательщик НДС 5%» или «работает без НДС (УСН)» */
  vat_note?: string;
  note?: string;
  is_default?: boolean;
}

/** Форма реквизитов, которую понимают PDF-генераторы. */
export interface PdfCompany {
  name: string;
  ogrn: string;
  inn: string;
  kpp: string;
  addressLines: string[];
  email: string;
  phone: string;
  signerTitle: string;
  signerName: string[];
}

const STORAGE_KEY = 'r3.legal-entities.v1';

const DEFAULT_ENTITY: LegalEntity = {
  id: 'le-r3',
  name: R3_COMPANY.name,
  full_name: 'Общество с ограниченной ответственностью «Р-3 ГРУП»',
  inn: R3_COMPANY.inn,
  kpp: R3_COMPANY.kpp,
  ogrn: R3_COMPANY.ogrn,
  address: R3_COMPANY.addressLines.join(' ').replace(/,\s*$/, ''),
  phone: R3_COMPANY.phone,
  email: R3_COMPANY.email,
  signer_title: R3_COMPANY.signerTitle,
  signer_name: R3_COMPANY.signerName.join(' '),
  vat_note: 'Плательщик НДС 5%',
  is_default: true,
};

let cache: LegalEntity[] | null = null;
const listeners = new Set<() => void>();

function read(): LegalEntity[] {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as LegalEntity[]) : null;
    cache = parsed && parsed.length > 0 ? parsed : [DEFAULT_ENTITY];
  } catch {
    cache = [DEFAULT_ENTITY];
  }
  return cache;
}

function write(list: LegalEntity[]) {
  cache = list;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

export function subscribeLegalEntities(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export const legalEntitiesApi = {
  list(): LegalEntity[] {
    return [...read()];
  },
  get(id?: string): LegalEntity | undefined {
    if (!id) return undefined;
    return read().find((e) => e.id === id);
  },
  default(): LegalEntity {
    const list = read();
    return list.find((e) => e.is_default) ?? list[0];
  },
  create(data: Omit<LegalEntity, 'id'>): LegalEntity {
    const entity: LegalEntity = { ...data, id: `le-${Date.now()}` };
    const list = [...read(), entity];
    write(entity.is_default ? list.map((e) => ({ ...e, is_default: e.id === entity.id })) : list);
    return entity;
  },
  update(id: string, patch: Partial<LegalEntity>): void {
    let list = read().map((e) => (e.id === id ? { ...e, ...patch } : e));
    if (patch.is_default) list = list.map((e) => ({ ...e, is_default: e.id === id }));
    write(list);
  },
  remove(id: string): void {
    const list = read().filter((e) => e.id !== id);
    write(list.length > 0 ? list : [DEFAULT_ENTITY]);
  },
};

/** Преобразование записи справочника в реквизиты для бланка. */
export function toPdfCompany(entity?: LegalEntity | null): PdfCompany | undefined {
  if (!entity) return undefined;
  const addr = (entity.address || '').trim();
  const addressLines = addr
    ? (addr.length > 46 ? splitAddress(addr) : [addr])
    : R3_COMPANY.addressLines;
  return {
    name: entity.name,
    ogrn: entity.ogrn || '',
    inn: entity.inn || '',
    kpp: entity.kpp || '',
    addressLines,
    email: entity.email || '',
    phone: entity.phone || '',
    signerTitle: entity.signer_title || R3_COMPANY.signerTitle,
    signerName: (entity.signer_name || R3_COMPANY.signerName.join(' ')).split(/\s+/),
  };
}

function splitAddress(addr: string): string[] {
  const parts = addr.split(', ');
  const lines: string[] = [];
  let cur = '';
  for (const p of parts) {
    if ((cur + p).length > 44 && cur) {
      lines.push(`${cur.trim().replace(/,$/, '')},`);
      cur = '';
    }
    cur += `${p}, `;
  }
  if (cur.trim()) lines.push(cur.trim().replace(/,$/, ''));
  return lines;
}
