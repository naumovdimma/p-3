export interface DocumentTemplateMetadata {
  id: number;
  name: string;
  type: string;
  description?: string;
}

export type DocumentTemplateGroup = 'cp' | 'contract' | 'other';

export const STATIC_DOCUMENT_TEMPLATES = {
  cp: { type: 'cp', name: 'Коммерческое предложение — деловой бланк' },
  contract: { type: 'contract', name: 'Договор подряда' },
  invoice: { type: 'invoice', name: 'Счёт на оплату' },
} as const;

export type GroupedDocumentTemplateMetadata = Record<DocumentTemplateGroup, DocumentTemplateMetadata[]>;

function normalizeTemplateValue(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru-RU');
}

function getTemplateGroup(type: string): DocumentTemplateGroup {
  const normalizedType = normalizeTemplateValue(type);
  if (normalizedType === 'cp') return 'cp';
  if (normalizedType === 'contract') return 'contract';
  return 'other';
}

function isStaticDuplicate(item: DocumentTemplateMetadata, group: DocumentTemplateGroup): boolean {
  const staticTemplate = group === 'cp'
    ? STATIC_DOCUMENT_TEMPLATES.cp
    : group === 'contract'
      ? STATIC_DOCUMENT_TEMPLATES.contract
      : STATIC_DOCUMENT_TEMPLATES.invoice;

  return normalizeTemplateValue(item.type) === staticTemplate.type
    && normalizeTemplateValue(item.name) === normalizeTemplateValue(staticTemplate.name);
}

/** Groups backend metadata and removes only exact type/name duplicates of static cards. */
export function groupDocumentTemplateMetadata(metadata: DocumentTemplateMetadata[]): GroupedDocumentTemplateMetadata {
  const groups: GroupedDocumentTemplateMetadata = { cp: [], contract: [], other: [] };

  metadata.forEach((item) => {
    const group = getTemplateGroup(item.type);
    if (!isStaticDuplicate(item, group)) groups[group].push(item);
  });

  return groups;
}
