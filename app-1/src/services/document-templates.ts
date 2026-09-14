/** Templates selectable by document generators.
 * Company data is supplied at generation time, so the template is reusable
 * for every legal entity in the directory.
 */
export const COMMERCIAL_PROPOSAL_TEMPLATE_ID = 'commercial-proposal-letterhead-v1';

export interface DocumentTemplateOption {
  id: string;
  name: string;
  type: 'cp' | 'contract' | 'invoice' | 'mounting_act';
  description: string;
  placeholders: string[];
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
};

/** Descriptor for the existing КП flow used by project and monthly-service cards. */
export const R3_COMMERCIAL_PROPOSAL_TEMPLATE = {
  type: 'cp',
  name: 'Коммерческое предложение — Р-3 ГРУП',
  description: 'КП с фирменным бланком Р-3 ГРУП, адресами и услугами, сроками, суммами, примечаниями и подписью.',
  sourceLabel: 'Проекты и услуги',
} as const;

export const DOCUMENT_TEMPLATE_OPTIONS: DocumentTemplateOption[] = [COMMERCIAL_PROPOSAL_TEMPLATE];
