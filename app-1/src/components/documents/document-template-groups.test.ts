import { describe, expect, it } from 'vitest';
import { groupDocumentTemplateMetadata } from './document-template-groups';

describe('groupDocumentTemplateMetadata', () => {
  it('keeps metadata in its type group and removes static-card duplicates', () => {
    const groups = groupDocumentTemplateMetadata([
      { id: 1, type: 'invoice', name: ' Счёт   на оплату ' },
      { id: 2, type: 'contract', name: 'Договор подряда' },
      { id: 3, type: 'cp', name: 'Коммерческое предложение — деловой бланк' },
      { id: 4, type: 'cp', name: 'КП для монтажа' },
      { id: 5, type: 'mounting_act', name: 'Акт монтажа', description: 'Акт выполненных работ' },
      { id: 6, type: 'unknown_future_type', name: 'Новый документ' },
      { id: 7, type: ' CP ', name: ' Коммерческое   предложение — Р-3 ГРУП ' },
    ]);

    expect(groups.cp.map((item) => item.id)).toEqual([3, 4, 7]);
    expect(groups.contract).toEqual([]);
    expect(groups.other.map((item) => item.id)).toEqual([5, 6]);
  });
});
