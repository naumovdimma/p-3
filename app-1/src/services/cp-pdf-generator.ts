import jsPDF from 'jspdf';
import autoTable, { type CellDef, type RowInput } from 'jspdf-autotable';
import type { CPTextBlock, Project } from '@/types/project';
import type { PdfCompany } from './legal-entities';
import { cpDocumentTotals } from '@/lib/cp-constructor';
import { groupLinesBySection } from '@/lib/cp-sections';
import {
  CP_TOTAL_FALLBACKS,
  composeCpDocTitle,
  composeCpIntro,
  composeCpNotes,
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
  type CpPeriodCell,
} from '@/lib/cp-periods';
import {
  R3_MARGIN,
  R3_GREY_FILL,
  drawR3Footer,
  drawR3Header,
  fmtMoney,
  registerR3Fonts,
} from './pdf/r3-cp-layout';

/** Минимальные данные позиции, которые нужны печатной форме КП. */
export interface CpDocumentItem {
  qty: number;
  item: { name: string; unit: string };
  total: number;
  siteId: string;
  /** Раздел КП (блок по системе); старые КП приходят без него. */
  section?: string;
  /** Дата периода предоставления (YYYY-MM-DD). */
  periodDate?: string;
}

const TABLE_TITLE_FALLBACK = 'Перечень работ и оборудования';

const COL_WIDTHS = {
  0: { cellWidth: 12 },
  1: { cellWidth: 30 },
  3: { cellWidth: 26 },
  4: { cellWidth: 24 },
  5: { cellWidth: 26 },
};

function sectionRow(title: string): RowInput {
  return [
    {
      content: title,
      colSpan: 6,
      styles: { fontStyle: 'bold' as const, halign: 'center' as const, fillColor: [255, 255, 255] as [number, number, number] },
    },
  ];
}

function totalRow(label: string, value: number, grey = false): RowInput {
  const fill = (grey ? R3_GREY_FILL : [255, 255, 255]) as [number, number, number];
  const cells: CellDef[] = grey
    ? [
        { content: '', colSpan: 1, styles: { fillColor: fill } },
        { content: label, colSpan: 4, styles: { fontStyle: 'bold', halign: 'center', fillColor: fill } },
        { content: fmtMoney(value), styles: { fontStyle: 'bold', halign: 'right', fillColor: fill } },
      ]
    : [
        { content: '', styles: { fillColor: fill } },
        { content: label, colSpan: 4, styles: { fontStyle: 'bold', halign: 'right', fillColor: fill } },
        { content: fmtMoney(value), styles: { fontStyle: 'bold', halign: 'right', fillColor: fill } },
      ];
  return cells;
}

export function generateCPPdf(
  project: Project,
  oneTimeItems: CpDocumentItem[],
  monthlyItems: CpDocumentItem[],
  finalOneTime: number,
  finalMonthly: number,
  siteLabel?: string,
  company?: PdfCompany,
  sectionTitles?: Record<string, string>,
  textBlocks?: CPTextBlock[],
  /** Заказчик из паспорта объекта: организация и контактные лица. */
  customer?: CpCustomerObject,
): Blob {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  registerR3Fonts(doc);

  const qd = project.sales.questionnaire_data;
  const sites = project.sites && project.sites.length > 0
    ? project.sites
    : [{ id: 'legacy', address: qd?.object_address || project.address || 'г. Москва' }];
  const addressFor = (siteId: string) => siteLabel || (siteId === '__common__' ? 'Все адреса проекта' : sites.find((site) => site.id === siteId)?.address || 'Адрес не указан');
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
  const tableTitle = composeCpTableTitle(blocks, textValues) || TABLE_TITLE_FALLBACK;
  const notes = composeCpNotes(blocks, textValues);
  // Срок исполнения заказа — дата по умолчанию для позиций без своей даты.
  const fallbackDate = project.sales.cp_deadline;
  // Объединение одинаковых дат можно отключить в конструкторе.
  const mergePeriods = project.sales.cp_merge_periods !== false;

  let y = drawR3Header(doc, {
    docNumber: String(project.request_number || '').replace(/^\D+/, '') || String(project.request_number || ''),
    title: docTitle,
    intro,
    customerLines: cpRecipientLines(recipient),
    company,
  });

  const body: RowInput[] = [];

  // Блоки КП идут в фиксированном порядке, нумерация позиций — сквозная по
  // всему предложению, а суммы блоков повторяются в подытогах.
  const groups = groupLinesBySection(
    [
      ...oneTimeItems.map((entry) => ({ ...entry, isMonthly: false })),
      ...monthlyItems.map((entry) => ({ ...entry, isMonthly: true })),
    ],
    sectionTitles,
  );
  let position = 0;
  const lineRow = (e: CpDocumentItem, periodCell: CpPeriodCell): RowInput => {
    position += 1;
    const cells: CellDef[] = [
      { content: String(position), styles: { halign: 'center' } },
      { content: addressFor(e.siteId), styles: { halign: 'center' } },
      { content: e.item.name, styles: { halign: 'center' } },
    ];
    // Покрытая строка объединённой ячейки не печатает свою ячейку периода:
    // autoTable растягивает rowSpan первой строки на все одинаковые даты.
    if (!periodCell.covered) {
      cells.push({
        content: periodCell.label,
        ...(periodCell.span > 1 ? { rowSpan: periodCell.span } : {}),
        styles: { halign: 'center' },
      });
    }
    cells.push(
      { content: `${e.qty}/${e.item.unit}`, styles: { halign: 'center' } },
      { content: fmtMoney(e.total), styles: { halign: 'right' } },
    );
    return cells;
  };

  const appendItems = (items: CpDocumentItem[], isMonthly: boolean) => {
    const ordered = mergePeriods ? sortRowsByPeriod(items, fallbackDate) : items;
    const periodCells = buildPeriodCells(ordered, {
      fallbackDate,
      merge: mergePeriods,
      fallbackLabel: isMonthly ? CP_MONTHLY_PERIOD_FALLBACK : CP_PERIOD_FALLBACK,
    });
    ordered.forEach((entry, index) => body.push(lineRow(entry, periodCells[index])));
  };

  groups.forEach((group) => {
    body.push(sectionRow(group.title));
    appendItems(group.oneTime, false);
    appendItems(group.monthly, true);
    if (group.oneTimeTotal > 0) {
      body.push(totalRow(`Итого по разделу «${group.title}», единоразово`, group.oneTimeTotal));
    }
    if (group.monthlyTotal > 0) {
      body.push(totalRow(`Итого по разделу «${group.title}», ежемесячно`, group.monthlyTotal));
    }
  });

  const totals = cpDocumentTotals(oneTimeItems, monthlyItems, finalOneTime, finalMonthly, {
    oneTime: cpTotalLabel(blocks, 'total-one-time', CP_TOTAL_FALLBACKS.oneTime, textValues),
    monthly: cpTotalLabel(blocks, 'total-monthly', CP_TOTAL_FALLBACKS.monthly, textValues),
  });
  totals.forEach(({ label, amount, isFinal }) => body.push(totalRow(label, amount, isFinal)));

  autoTable(doc, {
    startY: y,
    margin: { left: R3_MARGIN, right: R3_MARGIN },
    head: [
      [
        {
          content: tableTitle,
          colSpan: 6,
          styles: { halign: 'center' as const },
        },
      ],
      [
        '№пп',
        'Адрес предоставления услуг',
        'Наименование услуг',
        'Период предоставления',
        'Кол-во/ед. изм.',
        'Сумма',
      ],
    ],
    body,
    theme: 'grid',
    styles: {
      font: 'Roboto',
      fontSize: 8,
      cellPadding: 1.8,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      font: 'Roboto',
      fontStyle: 'bold',
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      halign: 'center',
      lineColor: [0, 0, 0],
      lineWidth: 0.2,
    },
    columnStyles: COL_WIDTHS,
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY;
  drawR3Footer(doc, y, notes);

  return doc.output('blob');
}

/** Named entry point for the reusable directory template. Keeping the
 * financial mapping in the established generator prevents divergence from
 * the existing project КП flow. */
export function generateCommercialProposalTemplatePdf(
  ...args: Parameters<typeof generateCPPdf>
): ReturnType<typeof generateCPPdf> {
  return generateCPPdf(...args);
}
