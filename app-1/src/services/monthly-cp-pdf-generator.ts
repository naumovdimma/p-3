import jsPDF from 'jspdf';
import autoTable, { type CellDef, type RowInput } from 'jspdf-autotable';
import {
  R3_GREY_FILL,
  R3_MARGIN,
  drawR3Footer,
  drawR3Header,
  fmtMoney,
  registerR3Fonts,
  type R3CompanyRequisites,
} from './pdf/r3-cp-layout';

export interface MonthlyCPBlock {
  label: string;
  equipment?: string;
  works: string[];
}

export interface MonthlyCPSiteSummary {
  address: string;
  blocks: MonthlyCPBlock[];
}

export interface MonthlyCPPdfInput {
  requestNumber: string;
  title: string;
  clientName: string;
  clientInn?: string;
  contacts: Array<{ full_name: string; position?: string; phone?: string; email?: string }>;
  validityLabel: string;
  validUntil?: string;
  sites: MonthlyCPSiteSummary[];
  monthlyTotal: number;
  copyIndex?: number;
  copyCount?: number;
  /** Юр. лицо, от которого выставляется КП */
  company?: R3CompanyRequisites;
  /** Примечание про НДС из справочника юр. лиц */
  vatNote?: string;
}

const INTRO_DEFAULT =
  'Общество с ограниченной ответственностью «Р-3 Груп» готова выполнить работы по техническому обслуживанию системы сопряжения ОСО с региональной системой оповещения (РСО) и предоставлению каналов связи для своевременного доведения информации и сигналов оповещения в автоматизированном режиме до населения города Москвы об угрозе возникновения или возникновении чрезвычайных ситуаций природного и техногенного характера.';

function intro(input: MonthlyCPPdfInput): string {
  if (!input.company) return INTRO_DEFAULT;
  return INTRO_DEFAULT.replace(
    'Общество с ограниченной ответственностью «Р-3 Груп»',
    input.company.name,
  );
}

function notes(input: MonthlyCPPdfInput): string[] {
  return [
    'При выполнении работ по сопряжению с РСО в соответствии с регламентом ГБУ "Система 112" следует учитывать, что при подаче заявки на подключение объекта к РСО г. Москвы необходимо предоставить копию договора на тех.обслуживание системы сопряжения и предоставление канала связи.',
    'Коммерческое предложение является ориентировочным, и может быть уточнено после проведения обследования на Объекте Заказчика.',
    'В соответствие с регламентом ГБУ "Система 112" выезд специалиста для проверки работоспособности системы оповещения населения г. Москвы оплачивает Заказчик сопряжения.',
    `Срок действия коммерческого предложения ${input.validityLabel}${
      input.validUntil ? ` (до ${new Date(input.validUntil).toLocaleDateString('ru-RU')})` : ''
    }.`,
    input.vatNote
      ? `${input.company?.name ?? 'ООО "Р-3 ГРУП"'} — ${input.vatNote.toLowerCase()}.`
      : 'ООО "Р-3 ГРУП" является плательщиком НДС 5%.',
  ];
}

function sectionRow(title: string): RowInput {
  return [
    {
      content: title,
      colSpan: 6,
      styles: {
        fontStyle: 'bold' as const,
        halign: 'center' as const,
        fillColor: [255, 255, 255] as [number, number, number],
      },
    },
  ];
}

function totalRow(label: string, value: number, grey = false): RowInput {
  const fill = (grey ? R3_GREY_FILL : [255, 255, 255]) as [number, number, number];
  const cells: CellDef[] = grey
    ? [
        { content: '', styles: { fillColor: fill } },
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

/** КП на ежемесячное обслуживание (ТО + каналы) в фирменном бланке Р-3 ГРУП. */
export function generateMonthlyCPPdf(input: MonthlyCPPdfInput): Blob {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  registerR3Fonts(doc);
  const pageW = doc.internal.pageSize.getWidth();

  let y = drawR3Header(doc, {
    docNumber: input.requestNumber,
    intro: intro(input),
    company: input.company,
    copyIndex: input.copyIndex,
    copyCount: input.copyCount,
  });

  // ── Блок «Заказчик» ──
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  y += 5;
  doc.text('Заказчик:', R3_MARGIN, y);
  doc.setFont('Roboto', 'normal');
  const clientLine = [input.clientName, input.clientInn ? `ИНН ${input.clientInn}` : '']
    .filter(Boolean)
    .join(', ');
  doc.text(doc.splitTextToSize(clientLine, pageW - R3_MARGIN * 2 - 22), R3_MARGIN + 20, y);
  y += 5;
  for (const c of input.contacts) {
    const line = [c.full_name, c.position, c.phone, c.email].filter(Boolean).join(' · ');
    if (!line) continue;
    doc.text(doc.splitTextToSize(line, pageW - R3_MARGIN * 2 - 22), R3_MARGIN + 20, y);
    y += 4.6;
  }
  y += 3;

  const body: RowInput[] = [];
  let row = 0;
  input.sites.forEach((site, si) => {
    body.push(sectionRow(`Раздел ${romanize(si + 1)}.  ${site.address || 'Адрес объекта'}`));
    const blocks = site.blocks.length ? site.blocks : [{ label: '—', works: [] } as MonthlyCPBlock];
    blocks.forEach((b) => {
      row += 1;
      body.push([
        { content: String(row), styles: { halign: 'center' } },
        { content: site.address || 'г. Москва', styles: { halign: 'center' } },
        {
          content: [b.label, b.equipment ? `Оборудование: ${b.equipment}` : '', b.works.join(', ')]
            .filter(Boolean)
            .join('\n'),
        },
        { content: '1 мес', styles: { halign: 'center' } },
        { content: '1/объект', styles: { halign: 'center' } },
        { content: '—', styles: { halign: 'center' } },
      ]);
    });
  });

  body.push(totalRow('Итого, ежемесячно за объект', input.monthlyTotal));
  body.push(
    totalRow(
      'ВСЕГО, ежемесячно за ТО АПУ+предоставление каналов связи, в т.ч. НДС 5%',
      input.monthlyTotal,
      true,
    ),
  );

  autoTable(doc, {
    startY: y,
    margin: { left: R3_MARGIN, right: R3_MARGIN },
    head: [
      [
        {
          content: 'ТЕХНИЧЕСКОЕ ОБСЛУЖИВАНИЕ и КАНАЛЫ СВЯЗИ (основной + резервный)',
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
    columnStyles: {
      0: { cellWidth: 12 },
      1: { cellWidth: 30 },
      3: { cellWidth: 26 },
      4: { cellWidth: 24 },
      5: { cellWidth: 26 },
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY;
  drawR3Footer(doc, y, notes(input), input.company);

  return doc.output('blob');
}

function romanize(n: number): string {
  const map = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  return map[n - 1] || String(n);
}
