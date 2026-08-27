import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { R3_COMPANY, R3_MARGIN, registerR3Fonts } from './pdf/r3-cp-layout';
import { R3_LOGO_PNG } from './assets/r3-brand';

export type MountingDocKind =
  | 'work_order'
  | 'mounting_act'
  | 'equipment_statement'
  | 'hidden_works_act';

export const MOUNTING_DOC_LABELS: Record<MountingDocKind, string> = {
  work_order: 'Наряд-задание на монтаж',
  mounting_act: 'Акт выполнения монтажных работ',
  equipment_statement: 'Ведомость смонтированного оборудования',
  hidden_works_act: 'Акт скрытых работ',
};

export interface MountingEquipmentRow {
  name: string;
  quantity: number;
  serial?: string;
}

export interface MountingPdfInput {
  requestNumber: string;
  clientName: string;
  clientInn?: string;
  address: string;
  objectTitle?: string;
  /** ФИО инженера/бригадира монтажа */
  engineerName?: string;
  /** Дата/время монтажа (ISO) */
  mountingDate?: string;
  /** Состав работ / чек-лист (выполненные пункты) */
  works: { title: string; done: boolean }[];
  equipment: MountingEquipmentRow[];
  /** Заметки по монтажу */
  note?: string;
}

const MONTH_GEN = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

const ruDate = (d: Date) => `${d.getDate()} ${MONTH_GEN[d.getMonth()]} ${d.getFullYear()} г.`;

const ruDateTime = (iso?: string) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const time = d.toTimeString().slice(0, 5);
  return `${ruDate(d)}, ${time}`;
};

function objectLine(input: MountingPdfInput): string {
  return [input.objectTitle, input.address].filter(Boolean).join(', ') || '—';
}

function drawLetterhead(doc: jsPDF, docNumberSuffix: string): number {
  const pageW = doc.internal.pageSize.getWidth();
  let y = 16;

  doc.addImage(R3_LOGO_PNG, 'PNG', R3_MARGIN, y, 30, 20.7);
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  doc.text(R3_COMPANY.name, pageW - R3_MARGIN, y + 4, { align: 'right' });
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(8.5);
  const info = [
    `ОГРН ${R3_COMPANY.ogrn}; ИНН ${R3_COMPANY.inn}; КПП ${R3_COMPANY.kpp}`,
    ...R3_COMPANY.addressLines,
    `e-mail: ${R3_COMPANY.email}; тел.: ${R3_COMPANY.phone}`,
  ];
  let hy = y + 9;
  info.forEach((line) => {
    doc.text(line, pageW - R3_MARGIN, hy, { align: 'right' });
    hy += 4.2;
  });
  y = Math.max(y + 24, hy) + 4;

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.4);
  doc.line(R3_MARGIN, y, pageW - R3_MARGIN, y);
  y += 8;

  doc.setFontSize(9);
  doc.text(`${ruDate(new Date())}   № ${docNumberSuffix}`, R3_MARGIN, y);
  return y + 10;
}

function drawTitle(doc: jsPDF, y: number, title: string, subtitle?: string): number {
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(13);
  doc.text(title, pageW / 2, y, { align: 'center' });
  y += 6;
  if (subtitle) {
    doc.setFont('Roboto', 'normal');
    doc.setFontSize(10);
    const lines = doc.splitTextToSize(subtitle, pageW - R3_MARGIN * 2);
    doc.text(lines, pageW / 2, y, { align: 'center' });
    y += lines.length * 5;
  }
  return y + 6;
}

function drawParagraphs(doc: jsPDF, y: number, paragraphs: string[]): number {
  const pageW = doc.internal.pageSize.getWidth();
  const contentW = pageW - R3_MARGIN * 2;
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(10);
  paragraphs.filter(Boolean).forEach((p) => {
    const lines = doc.splitTextToSize(p, contentW);
    doc.text(lines, R3_MARGIN, y);
    y += lines.length * 5 + 3;
  });
  return y + 2;
}

function drawInfoTable(doc: jsPDF, y: number, rows: [string, string][]): number {
  autoTable(doc, {
    startY: y,
    margin: { left: R3_MARGIN, right: R3_MARGIN },
    body: rows,
    theme: 'grid',
    styles: { font: 'Roboto', fontSize: 9.5, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.2 },
    columnStyles: { 0: { cellWidth: 60, fontStyle: 'bold' } },
  });
  return ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 8;
}

function drawSignatures(doc: jsPDF, y: number, left: string, right: string): void {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  if (y > pageH - 45) {
    doc.addPage();
    y = 25;
  }
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(10);
  doc.text(left, R3_MARGIN, y);
  doc.text(right, pageW / 2 + 5, y);
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(9);
  doc.text('_______________ / ______________', R3_MARGIN, y + 10);
  doc.text('_______________ / ______________', pageW / 2 + 5, y + 10);
  doc.setFontSize(8);
  doc.text('(подпись)              (Ф.И.О.)', R3_MARGIN, y + 15);
  doc.text('(подпись)              (Ф.И.О.)', pageW / 2 + 5, y + 15);
}

function equipmentBody(input: MountingPdfInput, withSerial: boolean): string[][] {
  const rows = input.equipment.length ? input.equipment : [{ name: '—', quantity: 0 }];
  return rows.map((r, i) => {
    const base = [String(i + 1), r.name, r.quantity ? String(r.quantity) : '—'];
    return withSerial ? [...base, r.serial || ''] : base;
  });
}

/** Генерация одного из монтажных документов на бланке R³GROUP. */
export function generateMountingPdf(
  kind: MountingDocKind,
  input: MountingPdfInput,
): { blob: Blob; fileName: string } {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  registerR3Fonts(doc);
  const contentW = doc.internal.pageSize.getWidth() - R3_MARGIN * 2;
  const obj = objectLine(input);
  const engineer = input.engineerName?.trim() || '________________________';
  const works = input.works.length ? input.works : [{ title: 'Монтажные работы согласно спецификации', done: false }];
  let y: number;
  let fileName: string;

  if (kind === 'work_order') {
    y = drawLetterhead(doc, `${input.requestNumber}-НЗ`);
    y = drawTitle(doc, y, 'НАРЯД-ЗАДАНИЕ НА МОНТАЖ', `по проекту № ${input.requestNumber}`);
    y = drawInfoTable(doc, y, [
      ['Заказчик', `${input.clientName}${input.clientInn ? `, ИНН ${input.clientInn}` : ''}`],
      ['Объект', obj],
      ['Дата и время выезда', ruDateTime(input.mountingDate)],
      ['Ответственный инженер', engineer],
    ]);
    y = drawParagraphs(doc, y, ['Состав работ:']);
    autoTable(doc, {
      startY: y,
      margin: { left: R3_MARGIN, right: R3_MARGIN },
      head: [['№', 'Наименование работы', 'Отметка о выполнении']],
      body: works.map((w, i) => [String(i + 1), w.title, w.done ? 'выполнено' : '']),
      styles: { font: 'Roboto', fontSize: 9.5, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.2 },
      headStyles: { font: 'Roboto', fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0] },
      columnStyles: { 0: { cellWidth: 12 }, 2: { cellWidth: contentW * 0.28 } },
    });
    let after = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
    y = drawParagraphs(doc, after + 8, ['Оборудование и материалы, выдаваемые в монтаж:']);
    autoTable(doc, {
      startY: y,
      margin: { left: R3_MARGIN, right: R3_MARGIN },
      head: [['№', 'Наименование', 'Кол-во', 'Серийный номер']],
      body: equipmentBody(input, true),
      styles: { font: 'Roboto', fontSize: 9.5, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.2 },
      headStyles: { font: 'Roboto', fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0] },
      columnStyles: { 0: { cellWidth: 12 }, 2: { cellWidth: 20 }, 3: { cellWidth: contentW * 0.28 } },
    });
    after = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
    y = drawParagraphs(doc, after + 8, [
      'Работы выполнять с соблюдением требований охраны труда, пожарной безопасности и пропускного режима объекта. По окончании работ оформить акт выполнения монтажных работ и передать фотоотчёт.',
      input.note ? `Примечания: ${input.note}` : '',
    ]);
    drawSignatures(doc, y, 'Выдал наряд:', 'Принял к исполнению:');
    fileName = `Наряд-задание_${input.requestNumber}.pdf`;
  } else if (kind === 'mounting_act') {
    y = drawLetterhead(doc, `${input.requestNumber}-АМ`);
    y = drawTitle(doc, y, 'АКТ', `выполнения монтажных работ по проекту № ${input.requestNumber}`);
    y = drawInfoTable(doc, y, [
      ['Заказчик', `${input.clientName}${input.clientInn ? `, ИНН ${input.clientInn}` : ''}`],
      ['Исполнитель', R3_COMPANY.name],
      ['Объект', obj],
      ['Дата производства работ', ruDateTime(input.mountingDate)],
      ['Ответственный инженер', engineer],
    ]);
    y = drawParagraphs(doc, y, [
      `Комиссия в составе представителя Исполнителя и представителя Заказчика составила настоящий акт о том, что на объекте ${obj} выполнены следующие монтажные работы:`,
    ]);
    autoTable(doc, {
      startY: y,
      margin: { left: R3_MARGIN, right: R3_MARGIN },
      head: [['№', 'Наименование работы', 'Результат']],
      body: works.map((w, i) => [String(i + 1), w.title, w.done ? 'выполнено' : 'не выполнено']),
      styles: { font: 'Roboto', fontSize: 9.5, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.2 },
      headStyles: { font: 'Roboto', fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0] },
      columnStyles: { 0: { cellWidth: 12 }, 2: { cellWidth: contentW * 0.25 } },
    });
    const after = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
    y = drawParagraphs(doc, after + 8, [
      'Смонтированное оборудование соответствует спецификации, работы выполнены в полном объёме и с надлежащим качеством. Претензий по объёму и качеству выполненных работ Заказчик не имеет.',
      input.note ? `Замечания: ${input.note}` : 'Замечания: отсутствуют.',
    ]);
    drawSignatures(doc, y, 'От Исполнителя:', 'От Заказчика:');
    fileName = `Акт_монтажа_${input.requestNumber}.pdf`;
  } else if (kind === 'equipment_statement') {
    y = drawLetterhead(doc, `${input.requestNumber}-ВО`);
    y = drawTitle(doc, y, 'ВЕДОМОСТЬ СМОНТИРОВАННОГО ОБОРУДОВАНИЯ', `Объект: ${obj}`);
    y = drawInfoTable(doc, y, [
      ['Проект', `№ ${input.requestNumber}`],
      ['Заказчик', input.clientName],
      ['Дата монтажа', ruDateTime(input.mountingDate)],
      ['Ответственный инженер', engineer],
    ]);
    autoTable(doc, {
      startY: y,
      margin: { left: R3_MARGIN, right: R3_MARGIN },
      head: [['№', 'Наименование оборудования', 'Кол-во', 'Серийный номер', 'Место установки']],
      body: equipmentBody(input, true).map((row) => [...row, '']),
      styles: { font: 'Roboto', fontSize: 9, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.2 },
      headStyles: { font: 'Roboto', fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0] },
      columnStyles: { 0: { cellWidth: 10 }, 2: { cellWidth: 16 }, 3: { cellWidth: 38 }, 4: { cellWidth: 38 } },
    });
    const after = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
    y = drawParagraphs(doc, after + 8, [
      'Ведомость составлена на основании спецификации проекта и данных, зафиксированных при монтаже. Гарантийный срок на смонтированное оборудование исчисляется с даты подписания акта выполнения монтажных работ.',
    ]);
    drawSignatures(doc, y, 'Составил (инженер):', 'Проверил (тех. надзор):');
    fileName = `Ведомость_оборудования_${input.requestNumber}.pdf`;
  } else {
    y = drawLetterhead(doc, `${input.requestNumber}-АСР`);
    y = drawTitle(doc, y, 'АКТ ОСВИДЕТЕЛЬСТВОВАНИЯ СКРЫТЫХ РАБОТ', `по проекту № ${input.requestNumber}`);
    y = drawInfoTable(doc, y, [
      ['Объект', obj],
      ['Заказчик', input.clientName],
      ['Исполнитель', R3_COMPANY.name],
      ['Дата освидетельствования', ruDateTime(input.mountingDate)],
      ['Ответственный инженер', engineer],
    ]);
    y = drawParagraphs(doc, y, [
      'К освидетельствованию предъявлены следующие скрытые работы: прокладка кабельных линий в кабель-каналах, гофрированных трубах, за подвесными потолками и в строительных конструкциях, монтаж закладных элементов и креплений оборудования.',
      'Работы выполнены по проектной документации с применением материалов, соответствующих спецификации. Отклонений от проекта не выявлено.',
    ]);
    autoTable(doc, {
      startY: y,
      margin: { left: R3_MARGIN, right: R3_MARGIN },
      head: [['№', 'Освидетельствованные работы', 'Результат']],
      body: works.map((w, i) => [String(i + 1), w.title, w.done ? 'соответствует проекту' : '']),
      styles: { font: 'Roboto', fontSize: 9.5, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.2 },
      headStyles: { font: 'Roboto', fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0] },
      columnStyles: { 0: { cellWidth: 12 }, 2: { cellWidth: contentW * 0.3 } },
    });
    const after = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
    y = drawParagraphs(doc, after + 8, [
      'Разрешается производство последующих работ по монтажу и пусконаладке оборудования.',
      input.note ? `Примечания: ${input.note}` : '',
    ]);
    drawSignatures(doc, y, 'От Исполнителя:', 'От Заказчика:');
    fileName = `Акт_скрытых_работ_${input.requestNumber}.pdf`;
  }

  return { blob: doc.output('blob'), fileName };
}
