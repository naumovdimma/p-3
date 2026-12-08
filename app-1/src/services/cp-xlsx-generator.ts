import type ExcelJS from 'exceljs';
import type { CPTextBlock, Project } from '@/types/project';
import type { PdfCompany } from './legal-entities';
import { R3_LOGO_PNG, R3_SEAL_JPG } from './assets/r3-brand';
import { cpDocumentTotals } from '@/lib/cp-constructor';
import { groupLinesBySection } from '@/lib/cp-sections';
import {
  CP_TOTAL_FALLBACKS,
  composeCpDocTitle,
  composeCpIntro,
  composeCpNotes,
  composeCpScope,
  composeCpTableTitle,
  cpTextBlocksForProject,
  cpTotalLabel,
} from '@/lib/cp-text-blocks';
import { cpRecipient, cpRecipientLines, type CpCustomerObject } from '@/lib/cp-recipient';
import {
  CP_MONTHLY_PERIOD_FALLBACK,
  CP_PERIOD_FALLBACK,
  buildPeriodCells,
  sortRowsByPeriod,
} from '@/lib/cp-periods';

interface CPItem {
  item: { name: string; unit: string };
  qty: number;
  total: number;
  siteId: string;
  /** Раздел КП (блок по системе); старые КП приходят без него. */
  section?: string;
  /** Дата периода предоставления (YYYY-MM-DD). */
  periodDate?: string;
}
const BORDER = { style: 'thin' as const, color: { argb: 'FF000000' } };
const BORDERS = { top: BORDER, left: BORDER, bottom: BORDER, right: BORDER };
const CURRENCY = '#,##0.00 [$₽-ru-RU]';
const BLUE = '1F4E78';

// exceljs implements these print properties at runtime, but older bundled
// typings omit them; keep the access typed instead of casting the whole sheet.
type PrintableSheet = ExcelJS.Worksheet & {
  pageMargins: Record<string, number>;
  printOptions: Record<string, boolean>;
  printArea: string;
};

function styleRow(row: ExcelJS.Row, options: Partial<ExcelJS.Style> = {}) {
  row.eachCell({ includeEmpty: true }, (cell) => {
    cell.font = { name: 'Arial', size: 10, ...options.font };
    cell.alignment = { vertical: 'middle', wrapText: true, ...options.alignment };
    cell.border = BORDERS;
    if (options.fill) cell.fill = options.fill;
  });
}

function mergeText(sheet: ExcelJS.Worksheet, row: number, value: string, end = 'I') {
  sheet.mergeCells(`A${row}:${end}${row}`);
  sheet.getCell(`A${row}`).value = value;
}

/** Styled and printable КП workbook, based on the supplied Excel template. */
export async function generateCPXlsx(
  project: Project, oneTimeItems: CPItem[], monthlyItems: CPItem[], finalOneTime: number,
  finalMonthly: number, siteLabel?: string, company?: PdfCompany,
  sectionTitles?: Record<string, string>,
  textBlocks?: CPTextBlock[],
  /** Заказчик из паспорта объекта: организация и контактные лица. */
  customer?: CpCustomerObject,
): Promise<Blob> {
  // Keep the heavy XLSX writer out of the initial application chunk. It is
  // loaded only when a user actually generates an Excel КП.
  const exceljsModule = await import('exceljs');
  const ExcelJSRuntime = exceljsModule.default ?? exceljsModule;
  const qd = project.sales.questionnaire_data;
  const sites = project.sites?.length ? project.sites : [{ id: 'legacy', address: qd?.object_address || project.address || 'г. Москва' }];
  const addressFor = (id: string) => siteLabel || (id === '__common__' ? 'Все адреса проекта' : sites.find((s) => s.id === id)?.address || 'Адрес не указан');
  const recipient = cpRecipient(project, customer);
  const client = recipient.organization;
  const textValues = {
    client,
    contact: recipient.contactName,
    contactPhone: recipient.contactPhone,
    contactEmail: recipient.contactEmail,
  };
  const blocks = textBlocks ?? cpTextBlocksForProject(project);
  const intro = composeCpIntro(blocks, textValues);
  const docTitle = composeCpDocTitle(blocks, textValues);
  const scopeLine = composeCpScope(blocks, textValues);
  const tableTitle = composeCpTableTitle(blocks, textValues);
  const book = new ExcelJSRuntime.Workbook();
  book.creator = 'R3 ERP'; book.created = new Date();
  const sheet = book.addWorksheet('КП', { properties: { defaultRowHeight: 18 } });
  sheet.columns = [
    { key: 'num', width: 7 }, { key: 'address', width: 27 }, { key: 'gap1', width: 3 },
    { key: 'service', width: 41 }, { key: 'gap2', width: 3 }, { key: 'period', width: 16 },
    { key: 'qty', width: 16 }, { key: 'gap3', width: 3 }, { key: 'sum', width: 17 },
  ];
  sheet.views = [{ showGridLines: false }];
  sheet.pageSetup = { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  const printableSheet = sheet as PrintableSheet;
  printableSheet.pageMargins = { left: 0.2, right: 0.2, top: 0.35, bottom: 0.35, header: 0.1, footer: 0.1 };
  printableSheet.printOptions = { horizontalCentered: true, verticalCentered: false };
  const logoId = book.addImage({ base64: R3_LOGO_PNG, extension: 'png' });
  sheet.addImage(logoId, { tl: { col: 0.65, row: 0.15 }, ext: { width: 120, height: 78 } });

  const companyName = company?.name || 'ООО «Р-3 ГРУП»';
  mergeText(sheet, 4, companyName, 'C'); mergeText(sheet, 5, `ОГРН ${company?.ogrn || ''}; ИНН ${company?.inn || ''}`, 'C');
  mergeText(sheet, 6, `КПП ${company?.kpp || ''}`, 'C'); mergeText(sheet, 7, company?.addressLines?.[0] || '', 'C');
  mergeText(sheet, 8, company?.addressLines?.slice(1).join(' ') || '', 'C'); mergeText(sheet, 9, `e-mail: ${company?.email || ''}`, 'C');
  mergeText(sheet, 10, `${new Date().toLocaleDateString('ru-RU')}  № ${project.request_number || '—'}`, 'C');
  for (let i = 4; i <= 10; i += 1) { styleRow(sheet.getRow(i), { alignment: { horizontal: 'center' } }); sheet.getRow(i).height = 17; }
  sheet.getRow(4).font = { name: 'Arial', size: 10, bold: true };

  // Получатель — в правом верхнем углу, а не в заголовке таблицы.
  cpRecipientLines(recipient).slice(0, 5).forEach((line, index) => {
    const rowNumber = 4 + index;
    sheet.mergeCells(`F${rowNumber}:I${rowNumber}`);
    const cell = sheet.getCell(`F${rowNumber}`);
    cell.value = line;
    cell.font = { name: 'Arial', size: 8, bold: index === 0 };
    cell.alignment = { horizontal: 'right', vertical: 'middle', wrapText: true };
    cell.border = BORDERS;
    sheet.getRow(rowNumber).height = 20;
  });

  mergeText(sheet, 13, docTitle || 'КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ'); sheet.getCell('A13').font = { name: 'Arial', size: 18, bold: true, color: { argb: `FF${BLUE}` } }; sheet.getCell('A13').alignment = { horizontal: 'center', vertical: 'middle' }; sheet.getRow(13).height = 30;
  mergeText(sheet, 14, intro); styleRow(sheet.getRow(14)); sheet.getRow(14).height = intro ? 42 : 18;
  mergeText(sheet, 15, scopeLine); mergeText(sheet, 16, tableTitle); styleRow(sheet.getRow(15)); styleRow(sheet.getRow(16));
  const header = sheet.addRow(['№пп', 'Адрес предоставления услуг', '', 'Наименование услуг', '', 'Период предоставления', 'Кол-во/ед. изм.', '', 'Сумма']);
  styleRow(header, { font: { bold: true, size: 9 }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE7E6E6' } }, alignment: { horizontal: 'center' } }); header.height = 36;

  // Блоки КП: фиксированный порядок, сквозная нумерация позиций и подытог
  // по каждому блоку; общие итоги остаются в конце предложения.
  type SectionRow = CPItem & { isMonthly: boolean };
  const sections = groupLinesBySection<SectionRow>(
    [
      ...oneTimeItems.map((entry) => ({ ...entry, isMonthly: false })),
      ...monthlyItems.map((entry) => ({ ...entry, isMonthly: true })),
    ],
    sectionTitles,
  );
  // Срок исполнения заказа — дата по умолчанию для позиций без своей даты.
  const fallbackDate = project.sales.cp_deadline;
  const mergePeriods = project.sales.cp_merge_periods !== false;
  let position = 0;
  const appendItems = (items: SectionRow[], isMonthly: boolean) => {
    const ordered = mergePeriods ? sortRowsByPeriod(items, fallbackDate) : items;
    const periodCells = buildPeriodCells(ordered, {
      fallbackDate,
      merge: mergePeriods,
      fallbackLabel: isMonthly ? CP_MONTHLY_PERIOD_FALLBACK : CP_PERIOD_FALLBACK,
    });
    const merges: Array<{ start: number; end: number }> = [];
    ordered.forEach((entry, index) => {
      position += 1;
      const periodCell = periodCells[index];
      // Дату пишем только в первую строку — её ячейка затем растягивается.
      const row = sheet.addRow([
        position,
        addressFor(entry.siteId),
        '',
        entry.item.name,
        '',
        periodCell.covered ? '' : periodCell.label,
        `${entry.qty}/${entry.item.unit}`,
        '',
        entry.total,
      ]);
      styleRow(row, { alignment: { horizontal: 'center' } });
      row.getCell(9).numFmt = CURRENCY;
      row.getCell(9).alignment = { horizontal: 'right', vertical: 'middle' };
      row.height = entry.item.name.length > 65 ? 40 : 27;
      if (!periodCell.covered && periodCell.span > 1) {
        merges.push({ start: row.number, end: row.number + periodCell.span - 1 });
      }
    });
    merges.forEach(({ start, end }) => sheet.mergeCells(`F${start}:F${end}`));
  };
  const appendSubtotal = (label: string, total: number) => {
    const row = sheet.addRow(['', label, '', '', '', '', '', '', total]);
    sheet.mergeCells(`B${row.number}:H${row.number}`);
    styleRow(row, { font: { bold: true }, alignment: { horizontal: 'right' } });
    row.getCell(9).numFmt = CURRENCY;
  };
  sections.forEach((group) => {
    const heading = sheet.addRow([group.title]);
    sheet.mergeCells(`A${heading.number}:I${heading.number}`);
    styleRow(heading, { font: { bold: true }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } }, alignment: { horizontal: 'center' } });
    appendItems(group.oneTime, false);
    appendItems(group.monthly, true);
    if (group.oneTimeTotal > 0) appendSubtotal(`Итого по разделу «${group.title}», единоразово`, group.oneTimeTotal);
    if (group.monthlyTotal > 0) appendSubtotal(`Итого по разделу «${group.title}», ежемесячно`, group.monthlyTotal);
  });
  const addGrand = (label: string, value: number) => { const row = sheet.addRow(['', label, '', '', '', '', '', '', value]); sheet.mergeCells(`B${row.number}:H${row.number}`); styleRow(row, { font: { bold: true }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } }, alignment: { horizontal: 'right' } }); row.getCell(9).numFmt = CURRENCY; };
  const totals = cpDocumentTotals(oneTimeItems, monthlyItems, finalOneTime, finalMonthly, {
    oneTime: cpTotalLabel(blocks, 'total-one-time', CP_TOTAL_FALLBACKS.oneTime, textValues),
    monthly: cpTotalLabel(blocks, 'total-monthly', CP_TOTAL_FALLBACKS.monthly, textValues),
  });
  totals.forEach(({ label, amount, isFinal }) => {
    if (isFinal) addGrand(label, amount);
    else appendSubtotal(label, amount);
  });
  const notes = composeCpNotes(blocks, textValues);
  const noteTitle = sheet.addRow(['Примечания:']); sheet.mergeCells(`A${noteTitle.number}:I${noteTitle.number}`); styleRow(noteTitle, { font: { bold: true } });
  notes.forEach((note, i) => { const row = sheet.addRow([`${i + 1}. ${note}`]); sheet.mergeCells(`A${row.number}:I${row.number}`); styleRow(row); row.height = 25; });
  const phone = sheet.addRow([`тел. ${company?.phone || ''}`]); sheet.mergeCells(`A${phone.number}:C${phone.number}`); styleRow(phone, { font: { bold: true } });
  const signature = sheet.addRow([company?.signerTitle || 'Управляющий']); sheet.mergeCells(`A${signature.number}:C${signature.number}`); styleRow(signature, { font: { bold: true }, alignment: { horizontal: 'center' } }); sheet.getCell(`I${signature.number}`).value = company?.signerName?.join(' ') || '';
  if (R3_SEAL_JPG) { const sealId = book.addImage({ base64: R3_SEAL_JPG, extension: 'jpeg' }); sheet.addImage(sealId, { tl: { col: 3.8, row: signature.number - 1 }, ext: { width: 120, height: 120 } }); }
  printableSheet.printArea = `A1:I${sheet.lastRow?.number || 1}`;
  const buffer = await book.xlsx.writeBuffer();
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
