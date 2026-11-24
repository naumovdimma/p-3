import { describe, expect, it } from 'vitest';
import type { CPTextBlock, Project } from '@/types/project';
import { generateCPPdf } from './cp-pdf-generator';
import { generateCPXlsx } from './cp-xlsx-generator';

const project = {
  id: 1,
  request_number: '123',
  address: 'Москва',
  client_name: 'ООО «Тест»',
  sites: [{ id: 'site-1', address: 'Москва, ул. 1' }],
  sales: {
    cp_deadline: '2026-01-31',
    cp_section_titles: { rso: 'Сопряжение с РСО' },
  },
} as unknown as Project;

const oneTimeItems = [
  { item: { name: 'Сопряжение ОСО', unit: 'комплект' }, qty: 1, total: 1000, siteId: 'site-1', section: 'rso' },
  { item: { name: 'Монтаж камеры', unit: 'шт' }, qty: 2, total: 500, siteId: 'site-1', section: 'other' },
];

const titles = project.sales.cp_section_titles;

const textBlocks: CPTextBlock[] = [
  { id: 'doc-title', kind: 'docTitle', text: 'КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ (тест)', enabled: true },
  { id: 'intro-main', kind: 'intro', text: 'Свой вводный абзац про {client}', enabled: true },
  { id: 'table-title', kind: 'tableTitle', text: 'Заголовок заказчика', enabled: true },
  { id: 'note-custom', kind: 'note', text: 'Своё примечание', enabled: true, custom: true },
  { id: 'note-tax', kind: 'note', text: 'Скрытое примечание', enabled: false },
];

describe('CP documents with sections', () => {
  it('builds a PDF with section blocks', () => {
    const blob = generateCPPdf(project, oneTimeItems, [], 1000, 0, undefined, undefined, titles, textBlocks);
    expect(blob.type).toBe('application/pdf');
    expect(blob.size).toBeGreaterThan(1000);
  });

  it('writes one block per section into the Excel workbook', async () => {
    const blob = await generateCPXlsx(project, oneTimeItems, [], 1000, 0, undefined, undefined, titles, textBlocks);
    const exceljsModule = await import('exceljs');
    const ExcelJSRuntime = exceljsModule.default ?? exceljsModule;
    const book = new ExcelJSRuntime.Workbook();
    // jsdom's Blob has no arrayBuffer(), so read it through FileReader.
    const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(blob);
    });
    await book.xlsx.load(buffer);
    const sheet = book.getWorksheet('КП');
    const values: string[] = [];
    sheet?.eachRow((row) => {
      row.eachCell((cell) => {
        if (typeof cell.value === 'string') values.push(cell.value);
      });
    });

    expect(values).toContain('Сопряжение с РСО');
    expect(values).toContain('Прочие работы и оборудование');
    expect(values.some((value) => value.startsWith('Итого по разделу «Сопряжение с РСО», единоразово'))).toBe(true);
    expect(values).toContain('Монтаж камеры');
    expect(values).not.toContain('Техническое обслуживание');
    expect(values).toContain('Свой вводный абзац про ООО «Тест»');
    expect(values).toContain('КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ (тест)');
    expect(values).toContain('Заголовок заказчика');
    expect(values).toContain('1. Своё примечание');
    expect(values).not.toContain('Скрытое примечание');
  });
});
