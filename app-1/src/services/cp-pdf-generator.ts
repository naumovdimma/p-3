import jsPDF from 'jspdf';
import autoTable, { type CellDef, type RowInput } from 'jspdf-autotable';
import type { Project } from '@/types/project';
import type { PdfCompany } from './legal-entities';
import {
  R3_MARGIN,
  R3_GREY_FILL,
  drawR3Footer,
  drawR3Header,
  fmtMoney,
  registerR3Fonts,
} from './pdf/r3-cp-layout';

interface EnrichedItem {
  priceId: string;
  qty: number;
  item: { name: string; unit: string; price: number; note: string };
  isMonthly: boolean;
  total: number;
  siteId: string;
}

const NOTES = [
  'При выполнении работ по сопряжению с РСО в соответствии с регламентом ГБУ "Система 112" следует учитывать, что при подаче заявки на подключение объекта к РСО г. Москвы необходимо предоставить копию договора на тех.обслуживание системы сопряжения и предоставление канала связи.',
  'Коммерческое предложение является ориентировочным, и может быть уточнено после проведения обследования на Объекте Заказчика.',
  'В соответствие с регламентом ГБУ "Система 112" выезд специалиста для проверки работоспособности системы оповещения населения г. Москвы оплачивает Заказчик сопряжения.',
  'Срок действия коммерческого предложения 1 месяц.',
  'Сумма и налоговый режим определяются реквизитами выбранного юр. лица.',
];

const INTRO =
  'Общество с ограниченной ответственностью «Р-3 Груп» готова выполнить работы по организации сопряжения ОСО с региональной системой оповещения (РСО) для своевременного доведения информации и сигналов оповещения в автоматизированном режиме до населения города Москвы об угрозе возникновения или возникновении чрезвычайных ситуаций природного и техногенного характера.';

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
  oneTimeItems: EnrichedItem[],
  monthlyItems: EnrichedItem[],
  finalOneTime: number,
  finalMonthly: number,
  siteLabel?: string,
  company?: PdfCompany,
): Blob {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  registerR3Fonts(doc);

  const qd = project.sales.questionnaire_data;
  const sites = project.sites && project.sites.length > 0
    ? project.sites
    : [{ id: 'legacy', address: qd?.object_address || project.address || 'г. Москва' }];
  const addressFor = (siteId: string) => siteLabel || (siteId === '__common__' ? 'Все адреса проекта' : sites.find((site) => site.id === siteId)?.address || 'Адрес не указан');
  const client = qd?.full_name || project.client_name || '';
  const period = project.sales.cp_deadline
    ? new Date(project.sales.cp_deadline).toLocaleDateString('ru-RU')
    : '40 р.дн.';

  let y = drawR3Header(doc, {
    docNumber: String(project.request_number || '').replace(/^\D+/, '') || String(project.request_number || ''),
    intro: INTRO,
    company,
  });

  const body: RowInput[] = [];

  if (oneTimeItems.length > 0) {
    body.push(sectionRow('Раздел I.  Организация сопряжения'));
    oneTimeItems.forEach((e, i) => {
      body.push([
        { content: String(i + 1), styles: { halign: 'center' } },
        { content: addressFor(e.siteId), styles: { halign: 'center' } },
        { content: e.item.name, styles: { halign: 'center' } },
        { content: period, styles: { halign: 'center' } },
        { content: `${e.qty}/${e.item.unit}`, styles: { halign: 'center' } },
        { content: fmtMoney(e.total), styles: { halign: 'right' } },
      ]);
    });
    body.push(totalRow('Итого единоразово за объект', finalOneTime));
  }

  if (monthlyItems.length > 0) {
    body.push(sectionRow('Раздел II.  Ежемесячная абонентская плата и техническое обслуживание'));
    monthlyItems.forEach((e, i) => {
      body.push([
        { content: String(i + 1), styles: { halign: 'center' } },
        { content: addressFor(e.siteId), styles: { halign: 'center' } },
        { content: e.item.name, styles: { halign: 'center' } },
        { content: '1 мес', styles: { halign: 'center' } },
        { content: `${e.qty}/${e.item.unit}`, styles: { halign: 'center' } },
        { content: fmtMoney(e.total), styles: { halign: 'right' } },
      ]);
    });
    body.push(totalRow('Итого, ежемесячно за объект', finalMonthly));
  }

  if (oneTimeItems.length > 0) {
    body.push(
      totalRow(
        'ВСЕГО, единоразово за АПУ РСО+организация VPN-канала за 1 объект, в т.ч. НДС 5%',
        finalOneTime,
        true,
      ),
    );
  }
  if (monthlyItems.length > 0) {
    body.push(
      totalRow(
        'ВСЕГО, ежемесячно за ТО АПУ+предоставление каналов связи за 1 объект, в т.ч. НДС 5%',
        finalMonthly,
        true,
      ),
    );
  }

  autoTable(doc, {
    startY: y,
    margin: { left: R3_MARGIN, right: R3_MARGIN },
    head: [
      [
        {
          content: client
            ? `СОПРЯЖЕНИЕ через АПУ РСО (VPN канал основной + резервный) — ${client}`
            : 'СОПРЯЖЕНИЕ через АПУ РСО (VPN канал основной + резервный)',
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
  drawR3Footer(doc, y, NOTES);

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
