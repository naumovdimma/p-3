import { describe, expect, it } from 'vitest';
import jsPDF from 'jspdf';
import autoTable, { type CellDef, type RowInput } from 'jspdf-autotable';
import type { CPTextBlock, Project } from '@/types/project';
import { generateCPPdf } from './cp-pdf-generator';
import { generateCPXlsx } from './cp-xlsx-generator';

function readBuffer(blob: Blob): Promise<ArrayBuffer> {
  // jsdom's Blob has no arrayBuffer(), so read it through FileReader.
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

async function workbookSheet(blob: Blob) {
  const exceljsModule = await import('exceljs');
  const ExcelJSRuntime = exceljsModule.default ?? exceljsModule;
  const book = new ExcelJSRuntime.Workbook();
  await book.xlsx.load(await readBuffer(blob));
  return book.getWorksheet('КП');
}

async function sheetValues(blob: Blob): Promise<string[]> {
  const sheet = await workbookSheet(blob);
  const values: string[] = [];
  sheet?.eachRow((row) => {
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

  it('writes the original positions, signed discount and separate monthly total to Excel', async () => {
    const monthlyItems = [{ ...oneTimeItems[0], item: { name: 'ТО', unit: 'мес.' }, total: 250 }];
    const totalLabels: CPTextBlock[] = [
      ...textBlocks,
      { id: 'total-one-time', kind: 'total', text: 'Разовые работы', enabled: true },
      { id: 'total-monthly', kind: 'total', text: 'Ежемесячные услуги', enabled: true },
    ];
    const sheet = await workbookSheet(
      await generateCPXlsx(project, oneTimeItems, monthlyItems, 1275.25, 250, undefined, undefined, titles, totalLabels),
    );
    const positions = new Map<string, number>();
    const totals = new Map<string, number>();
    sheet?.eachRow((row) => {
      const amount = row.getCell('I').value;
      if (typeof amount !== 'number') return;
      if (typeof row.getCell('A').value === 'number') positions.set(String(row.getCell('D').value), amount);
      else totals.set(String(row.getCell('B').value), amount);
    });
    expect(positions).toEqual(new Map([
      ['Сопряжение ОСО', 1000], ['Монтаж камеры', 500], ['ТО', 250],
    ]));
    expect(totals.get('Сумма позиций (разово)')).toBe(1500);
    expect(totals.get('Скидка (разово)')).toBe(-224.75);
    expect(totals.get('Разовые работы (с учётом скидки)')).toBe(1275.25);
    expect(totals.get('Ежемесячные услуги')).toBe(250);
    expect(totals.has('Сумма позиций (ежемесячно)')).toBe(false);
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

describe('CP period column', () => {
  const periodItem = (
    name: string,
    periodDate: string,
    total = 100,
  ) => ({
    item: { name, unit: 'шт' },
    qty: 1,
    total,
    siteId: 'site-1',
    section: 'other',
    periodDate,
  });

  it('merges equal dates of one address into a single Excel cell', async () => {
    const items = [periodItem('Позиция один', '2026-03-01'), periodItem('Позиция два', '2026-03-01', 200)];
    const sheet = await workbookSheet(
      await generateCPXlsx(project, items, [], 300, 0, undefined, undefined, titles, textBlocks),
    );

    expect(sheet?.getCell('F19').value).toBe('01.03.2026');
    expect(sheet?.getCell('F19').isMerged).toBe(true);
    // Вторая строка входит в ту же ячейку, а не печатает дату повторно.
    expect(sheet?.getCell('F20').master.address).toBe('F19');
  });

  it('prints different dates separately and never sums them', async () => {
    const items = [periodItem('Позиция один', '2026-03-01'), periodItem('Позиция два', '2026-02-15', 200)];
    const sheet = await workbookSheet(
      await generateCPXlsx(project, items, [], 300, 0, undefined, undefined, titles, textBlocks),
    );

    // Внутри раздела позиции идут по возрастанию даты.
    expect(sheet?.getCell('D19').value).toBe('Позиция два');
    expect(sheet?.getCell('F19').value).toBe('15.02.2026');
    expect(sheet?.getCell('F20').value).toBe('01.03.2026');
    expect(sheet?.getCell('F19').isMerged).toBe(false);
  });

  it('keeps a date on every row when merging is disabled', async () => {
    const withoutMerge = {
      ...project,
      sales: { ...project.sales, cp_merge_periods: false },
    } as unknown as Project;
    const items = [periodItem('Позиция один', '2026-03-01'), periodItem('Позиция два', '2026-03-01', 200)];
    const sheet = await workbookSheet(
      await generateCPXlsx(withoutMerge, items, [], 300, 0, undefined, undefined, titles, textBlocks),
    );

    expect(sheet?.getCell('F19').value).toBe('01.03.2026');
    expect(sheet?.getCell('F20').value).toBe('01.03.2026');
    expect(sheet?.getCell('F19').isMerged).toBe(false);
  });
});

describe('period rowSpan layout', () => {
  /** Same row shape the PDF generator builds: the covered row omits the period cell. */
  function bodyRow(index: number, name: string, period: string, covered: boolean, span = 1): CellDef[] {
    const cells: CellDef[] = [
      { content: String(index) },
      { content: 'Адрес' },
      { content: name },
    ];
    if (!covered) {
      cells.push({ content: period, ...(span > 1 ? { rowSpan: span } : {}) });
    }
    cells.push({ content: '1/шт' }, { content: '100' });
    return cells;
  }

  it('keeps columns aligned when one period cell spans two rows', () => {
    const drawn: Array<{ row: number; column: number; text: string }> = [];
    const doc = new jsPDF();
    autoTable(doc, {
      head: [['№', 'Адрес', 'Наименование', 'Период', 'Кол-во', 'Сумма']],
      body: [
        bodyRow(1, 'Первая', '01.03.2026', false, 2),
        bodyRow(2, 'Вторая', '', true),
        bodyRow(3, 'Третья', '01.04.2026', false),
      ] as RowInput[],
      didDrawCell: (data) => {
        if (data.section !== 'body') return;
        drawn.push({
          row: data.row.index,
          column: data.column.index,
          text: String(data.cell.text.join(' ')),
        });
      },
    });

    // Одинаковая дата печатается один раз, следующая дата — отдельной ячейкой.
    expect(drawn.filter((cell) => cell.column === 3).map((cell) => cell.text))
      .toEqual(['01.03.2026', '01.04.2026']);
    const second = drawn.filter((cell) => cell.row === 1);
    // Пропуск ячейки периода не сдвигает количество и сумму во второй строке.
    expect(second.find((cell) => cell.column === 2)?.text).toBe('Вторая');
    expect(second.find((cell) => cell.column === 4)?.text).toBe('1/шт');
    expect(second.find((cell) => cell.column === 5)?.text).toBe('100');
    expect(second.some((cell) => cell.column === 3)).toBe(false);
  });
});
