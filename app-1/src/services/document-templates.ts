import { http } from './http-client';
import type { LegalEntity } from './legal-entities';

/** Templates stored in the document directory. */
export const COMMERCIAL_PROPOSAL_TEMPLATE_ID = 'cp_r3';

export type DocumentTemplateType = 'cp' | 'contract' | 'invoice' | 'mounting_act' | string;

export type CpTemplateKey = 'cp_r3' | 'cp_psk_systema' | 'legacy';

export interface DocumentTemplateOption {
  id: string;
  name: string;
  type: DocumentTemplateType;
  description: string;
  placeholders: string[];
  template_key?: CpTemplateKey | string;
}

export interface DocumentTemplateMetadata {
  id: string | number;
  name: string;
  type: DocumentTemplateType;
  description?: string;
  template_key?: CpTemplateKey | string;
  status?: 'draft' | 'published' | 'archived';
}

export const COMMERCIAL_PROPOSAL_TEMPLATE: DocumentTemplateOption = {
  id: COMMERCIAL_PROPOSAL_TEMPLATE_ID,
  name: 'Коммерческое предложение — деловой бланк',
  type: 'cp',
  description: 'Шапка с реквизитами, номер и дата, таблица услуг, итоги и блок подписи.',
  placeholders: [
    'legal_entity', 'client_name', 'document_number', 'document_date',
    'object_address', 'items', 'delivery_period', 'one_time_total', 'monthly_total',
  ],
  template_key: 'cp_r3',
};

/** Descriptor for the existing КП flow used by project and monthly-service cards. */
export const R3_COMMERCIAL_PROPOSAL_TEMPLATE = {
  type: 'cp',
  name: 'Коммерческое предложение — Р-3 ГРУП',
  description: 'КП с фирменным бланком Р-3 ГРУП, адресами и услугами, сроками, суммами, примечаниями и подписью.',
  sourceLabel: 'Проекты и услуги',
  templateKey: 'cp_r3' as const,
} as const;

export const DOCUMENT_TEMPLATE_OPTIONS: DocumentTemplateOption[] = [COMMERCIAL_PROPOSAL_TEMPLATE];

const FALLBACK_CP_TEMPLATE: DocumentTemplateMetadata = {
  id: 'fallback-cp-r3',
  name: R3_COMMERCIAL_PROPOSAL_TEMPLATE.name,
  type: 'cp',
  description: 'Универсальный формат Р-3 ГРУП для юр. лица без привязанного шаблона.',
  template_key: 'cp_r3',
  status: 'published',
};

let cache: DocumentTemplateMetadata[] = [];
const listeners = new Set<() => void>();

function write(next: DocumentTemplateMetadata[]) {
  cache = next;
  listeners.forEach((listener) => listener());
}

export function subscribeDocumentTemplates(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const documentTemplatesApi = {
  list(): DocumentTemplateMetadata[] {
    return [...cache];
  },
  async load(): Promise<DocumentTemplateMetadata[]> {
    const rows = await http.get<DocumentTemplateMetadata[]>('/document-template');
    const normalized = rows.map((row) => ({ ...row, id: String(row.id) }));
    write(normalized);
    return normalized;
  },
};

export function cpTemplates(templates: DocumentTemplateMetadata[]): DocumentTemplateMetadata[] {
  return templates.filter((template) => template.type.trim().toLowerCase() === 'cp');
}

/** Source of truth for the renderer: entity relation first, safe R-3 fallback second. */
export function resolveCpTemplate(
  entity: Pick<LegalEntity, 'document_template_id'> | undefined,
  templates: DocumentTemplateMetadata[],
): DocumentTemplateMetadata {
  const linked = entity?.document_template_id
    ? cpTemplates(templates).find((template) => String(template.id) === String(entity.document_template_id))
    : undefined;
  return linked ?? cpTemplates(templates).find((template) => template.template_key === 'cp_r3') ?? FALLBACK_CP_TEMPLATE;
}
