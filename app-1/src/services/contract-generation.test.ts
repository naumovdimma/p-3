import { describe, expect, it } from 'vitest';
import {
  buildContractSections,
  EMPTY_CONTRACT_PARTY,
  generateContractPdf,
  type ContractData,
} from './contract-pdf-generator';
import { generateContractDocx } from './docx-generators';
import { R3_BANK_DEFAULTS } from './invoice-pdf-generator';

function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

describe('contract document generation', () => {
  it('generates non-empty PDF and Word files from the same contract data', async () => {
    const data: ContractData = {
      number: 'QA-1',
      date: '2026-09-18',
      city: 'Москва',
      customer: { ...EMPTY_CONTRACT_PARTY, name: 'ООО «Проверка»' },
      bank: R3_BANK_DEFAULTS,
      object_name: 'Проверочный объект',
      object_address: 'г. Москва',
      vat_percent: 5,
      advance_percent: 50,
      advance_days: 3,
      work_days: 20,
      warranty_months: 12,
      penalty_percent: 0.1,
      responsible_contractor: '',
      responsible_customer: '',
      sections: [],
      estimate: [{ id: 'line-1', name: 'Монтаж оборудования', unit: 'шт.', qty: 1, price: 1000 }],
      tz_text: 'Проверочное техническое задание',
      copies: 2,
    };
    const sections = buildContractSections(data);
    const pdf = generateContractPdf({ ...data, sections });
    const docx = await generateContractDocx(data, sections);

    expect(pdf.type).toBe('application/pdf');
    expect(docx.type).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    expect(pdf.size).toBeGreaterThan(1000);
    expect(docx.size).toBeGreaterThan(1000);
    expect(new TextDecoder().decode(await readBlobBytes(pdf.slice(0, 5)))).toBe('%PDF-');
    expect(Array.from(await readBlobBytes(docx.slice(0, 4)))).toEqual([0x50, 0x4b, 0x03, 0x04]);
  });
});
