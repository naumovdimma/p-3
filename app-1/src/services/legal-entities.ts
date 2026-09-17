// ── Справочник юр. лиц и реквизитов для документов ──
// Данные используются в КП, договорах, счетах и прочих бланках.

import { R3_COMPANY } from './pdf/r3-cp-layout';
import { http } from './http-client';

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
  /** Связанный шаблон оформления КП из справочника документов. */
  document_template_id?: string;
  status?: 'draft' | 'published' | 'archived';
  is_test?: boolean;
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

let cache: LegalEntity[] = [];
const listeners = new Set<() => void>();

function write(list: LegalEntity[]) {
  cache = list;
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
    return [...cache];
  },
  get(id?: string): LegalEntity | undefined {
    if (!id) return undefined;
    return cache.find((e) => e.id === id);
  },
  default(): LegalEntity {
    return cache.find((e) => e.is_default) ?? cache[0] ?? DEFAULT_ENTITY;
  },
  async load(): Promise<LegalEntity[]> {
    const rows = await http.get<LegalEntity[]>('/legal-entity');
    // REST integer primary keys arrive as numbers, while selectors and local
    // references use strings. Keep one stable ID shape so selecting a card
    // reliably resolves its banking details.
    const normalized = rows.map((entity) => ({
      ...entity,
      id: String(entity.id),
      document_template_id: entity.document_template_id != null ? String(entity.document_template_id) : undefined,
    }));
    write(normalized); return normalized;
  },
  create(data: Omit<LegalEntity, 'id'>): LegalEntity {
    const entity = { ...data, id: `local-${Date.now()}` } as LegalEntity;
    void http.post<LegalEntity>('/legal-entity', data).then(() => legalEntitiesApi.load());
    return entity;
  },
  update(id: string, patch: Partial<LegalEntity>): void {
    void http.patch<LegalEntity>(`/legal-entity/${id}`, patch).then(() => legalEntitiesApi.load());
  },
  remove(id: string): void {
    void http.delete(`/legal-entity/${id}`).then(() => legalEntitiesApi.load());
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
