import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { generateCPXlsx } from './cp-xlsx-generator';
import type { Project } from '@/types/project';

describe('generateCPXlsx', () => {
  it('creates a readable XLSX workbook with dynamic CP rows', async () => {
    const project = {
      request_number: '42',
      client_name: 'ООО Заказчик',
      address: 'г. Москва',
      sites: [{ id: 'site-1', address: 'г. Москва, ул. Тестовая, 1' }],
      sales: { questionnaire_data: { full_name: 'ООО Заказчик' } },
    } as unknown as Project;
    const blob = generateCPXlsx(
      project,
      [{ item: { name: 'Монтаж оборудования', unit: 'комплект' }, qty: 2, total: 120000, siteId: 'site-1' }],
      [{ item: { name: 'Техническое обслуживание', unit: 'объект' }, qty: 1, total: 4500, siteId: 'site-1' }],
      120000,
      4500,
    );

    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(blob);
    });
    const workbook = XLSX.read(bytes, { type: 'array' });
    const values = XLSX.utils.sheet_to_json<(string | number)[]>(workbook.Sheets.КП, { header: 1 });
    expect(workbook.SheetNames).toEqual(['КП']);
    expect(values.flat().join(' ')).toContain('Монтаж оборудования');
    expect(values.flat()).toContain(120000);
    expect(values.flat()).toContain(4500);
  });
});
