import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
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
    const blob = await generateCPXlsx(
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
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes);
    const sheet = workbook.getWorksheet('КП');
    expect(sheet).toBeDefined();
    expect(sheet?.getCell('D19').value).toBe('Монтаж оборудования');
    expect(sheet?.getCell('I19').value).toBe(120000);
    expect(sheet?.getCell('I19').numFmt).toContain('₽');
    expect(sheet?.getImages().length).toBeGreaterThanOrEqual(2);
  });

  it('prints a position added in the CP constructor with its own price', async () => {
    const project = {
      request_number: '43',
      client_name: 'ООО Заказчик',
      address: 'г. Москва',
      sites: [{ id: 'site-1', address: 'г. Москва, ул. Тестовая, 1' }],
      sales: { questionnaire_data: { full_name: 'ООО Заказчик' } },
    } as unknown as Project;
    // Shape produced by enrichLines() for a line that has no price list row.
    const manualLine = [{
      key: 'cp-line-1',
      priceId: null,
      siteId: 'site-1',
      name: 'Авторская позиция',
      unit: 'услуга',
      price: 9999,
      qty: 2,
      isMonthly: false,
      item: { name: 'Авторская позиция', unit: 'услуга', price: 9999 },
      total: 19998,
    }];

    const blob = await generateCPXlsx(project, manualLine, [], 19998, 0);
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(blob);
    });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes);
    const sheet = workbook.getWorksheet('КП');
    expect(sheet?.getCell('D19').value).toBe('Авторская позиция');
    expect(sheet?.getCell('G19').value).toBe('2/услуга');
    expect(sheet?.getCell('I19').value).toBe(19998);
  });
});
