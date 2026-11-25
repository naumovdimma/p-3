import { describe, expect, it } from 'vitest';
import type { CPTextBlock, Project } from '@/types/project';
import { generateCPPdf } from './cp-pdf-generator';
import { generateCPXlsx } from './cp-xlsx-generator';

async function sheetValues(blob: Blob): Promise<string[]> {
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
  const values: string[] = [];
  book.getWorksheet('КП')?.eachRow((row) => {
    row.eachCell((cell) => {
      if (typeof cell.value === 'string') values.push(cell.value);
    });
  });
  return values;
}

const project = {
  id: 1,
  request_number: '123',
  address: 'Москва',
  client_name: 'ООО «Тест»',
  sites: [{ id: 'site-1', address: 'Москва, ул. 1' }],
  sales: {
    cp_deadline: '2026-01-31',
    cp_section_titles: { rso: 'Сопряжение с РСО' },
    questionnaire_data: {
      full_name: 'ООО «Тест»',
      contacts: [
        { full_name: 'Иванов Иван', position: 'Директор', phone: '+7 900 111-11-11', email: 'ivan@test.ru' },
      ],
    },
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
    const values = await sheetValues(blob);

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
    expect(values).toContain('Заказчик: ООО «Тест»');
    expect(values).toContain('Контактное лицо: Иванов Иван');
    expect(values).toContain('Должность: Директор');
    expect(values).toContain('Тел.: +7 900 111-11-11');
    expect(values).toContain('E-mail: ivan@test.ru');
    expect(values).not.toContain('Заголовок заказчика — ООО «Тест»');
  });

  it('prints the object organization and the project contact person in the recipient block', async () => {
    const projectFromRequest = {
      ...project,
      client_name: 'Иванов Иван',
      client_phone: '+7 900 444-44-44',
      sales: {
        ...project.sales,
        questionnaire_data: { full_name: '', contacts: [] },
      },
    } as unknown as Project;
    const blob = await generateCPXlsx(
      projectFromRequest,
      oneTimeItems,
      [],
      1000,
      0,
      undefined,
      undefined,
      titles,
      textBlocks,
      {
        organization: 'ООО «Алертком»',
        contacts: [{ name: 'Иванов Иван', role: 'Директор' }],
      },
    );
    const values = await sheetValues(blob);

    expect(values).toContain('Заказчик: ООО «Алертком»');
    expect(values).toContain('Контактное лицо: Иванов Иван');
    expect(values).toContain('Должность: Директор');
    expect(values).toContain('Тел.: +7 900 444-44-44');
    expect(values).not.toContain('Заказчик: Иванов Иван');
  });
});
