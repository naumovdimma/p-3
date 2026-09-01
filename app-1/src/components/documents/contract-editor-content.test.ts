import { describe, expect, it } from 'vitest';
import { contractObjectPhrase, formatContractAddresses, formatContractObjects, type ContractData } from '@/services/contract-pdf-generator';
import { editorTextFor, highlightedEditorHtml, updateDynamicValues } from './contract-editor-content';

const data = (objectAddress: string): ContractData => ({
  number: '12', date: '2026-01-01', city: 'Москва',
  customer: { name: 'ООО «Тест»', inn: '', kpp: '', ogrn: '', address: '', phone: '', email: '', account: '', bank_name: '', corr_account: '', bik: '', signer_title_genitive: '', signer_name_genitive: '', signer_title: '', signer_short: '' },
  bank: { account: '', bank_name: '', corr_account: '', bik: '' },
  object_name: 'БЦ «Северный»', object_address: objectAddress,
  vat_percent: 5, advance_percent: 100, advance_days: 3, work_days: 20, warranty_months: 12, penalty_percent: 0.1,
  responsible_contractor: '', responsible_customer: '', sections: [], estimate: [], tz_text: '', copies: 2,
});

describe('contract address CRM values', () => {
  it('keeps each project object number, name, and address together', () => {
    const objects = [
      { number: '1', name: 'Северный', address: 'ул. Ленина, 1' },
      { number: '2', name: 'Южный', address: 'ул. Мира, 2' },
    ];
    expect(formatContractObjects(objects)).toBe('объект № 1 «Северный», расположенный по адресу: ул. Ленина, 1; объект № 2 «Южный», расположенный по адресу: ул. Мира, 2');
    expect(contractObjectPhrase({ ...data(''), objects })).toContain('объект № 2 «Южный»');
  });

  it('normalizes one or several addresses and handles absence', () => {
    expect(formatContractAddresses('  ул. Ленина, 1;\n ул. Мира, 2 ')).toBe('ул. Ленина, 1; ул. Мира, 2');
    expect(contractObjectPhrase(data('ул. Ленина, 1; ул. Мира, 2'))).toContain('расположенном по адресам: ул. Ленина, 1; ул. Мира, 2');
    expect(contractObjectPhrase(data(''))).toBe('БЦ «Северный»');
  });

  it('updates the address list without replacing unrelated manual text', () => {
    const previous = data('ул. Ленина, 1');
    const current = data('ул. Ленина, 1; ул. Мира, 2');
    const original = [{ id: 'subject', title: 'ПРЕДМЕТ ДОГОВОРА', body: '1.1. Подрядчик обязуется выполнить комплекс работ на объекте: БЦ «Северный», расположенном по адресу: ул. Ленина, 1.' }];
    const text = `${editorTextFor(original, previous)}\nРучная оговорка заказчика`;
    const updated = updateDynamicValues(text, previous, current);
    expect(updated).toContain('расположенном по адресам: ул. Ленина, 1; ул. Мира, 2.');
    expect(updated).toContain('Ручная оговорка заказчика');
    expect(highlightedEditorHtml(updated, current)).toContain('ул. Ленина, 1; ул. Мира, 2');
  });
});
