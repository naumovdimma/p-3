export interface DocumentTemplateMetadata {
  id: number | string;
  name: string;
  type: string;
  description?: string;
  template_key?: string;
}

export type DocumentTemplateGroup = 'cp' | 'contract' | 'other';

export const STATIC_DOCUMENT_TEMPLATES = {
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

type StaticTemplateDescriptor = Pick<DocumentTemplateMetadata, 'type' | 'name'>;

const STATIC_TEMPLATES_BY_GROUP: Record<DocumentTemplateGroup, readonly StaticTemplateDescriptor[]> = {
  // КП-карточки полностью определяются backend-метаданными; здесь нельзя
  // добавлять или отбрасывать статические варианты.
  cp: [],
  contract: [STATIC_DOCUMENT_TEMPLATES.contract],
  other: [STATIC_DOCUMENT_TEMPLATES.invoice],
};

function isStaticDuplicate(item: DocumentTemplateMetadata, group: DocumentTemplateGroup): boolean {
  return STATIC_TEMPLATES_BY_GROUP[group].some((staticTemplate) =>
    normalizeTemplateValue(item.type) === normalizeTemplateValue(staticTemplate.type)
    && normalizeTemplateValue(item.name) === normalizeTemplateValue(staticTemplate.name),
  );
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
