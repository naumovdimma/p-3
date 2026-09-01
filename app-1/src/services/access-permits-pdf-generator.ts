import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { R3_COMPANY, R3_MARGIN, registerR3Fonts } from './pdf/r3-cp-layout';
import { R3_LOGO_PNG, R3_SEAL_JPG } from './assets/r3-brand';
import { normalizeAccessVehicles } from './access-vehicles';
import type { AccessVehicle } from '@/types/project';

export type AccessDocKind =
  | 'responsible_letter'
  | 'responsible_order'
  | 'employees_list'
  | 'vehicles_request';

export interface AccessPermitsPdfInput {
  requestNumber: string;
  clientName: string;
  clientInn?: string;
  address: string;
  objectTitle?: string;
  /** ФИО, должность ответственного за производство работ */
  worksResponsible?: string;
  /** ФИО сотрудников — по одному в строке */
  employees?: string;
  /** Структурированный список автомобилей (старый текст тоже поддерживается) */
  vehicles?: AccessVehicle[] | string;
}

const MONTH_GEN = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

const ruDate = (d: Date) => `${d.getDate()} ${MONTH_GEN[d.getMonth()]} ${d.getFullYear()} г.`;

const splitLines = (value?: string) =>
  (value ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

export const ACCESS_DOC_LABELS: Record<AccessDocKind, string> = {
  responsible_letter: 'Письмо об ответственном за производство работ',
  responsible_order: 'Приказ о назначении ответственного',
  employees_list: 'Список сотрудников на допуск',
  vehicles_request: 'Заявка на автомобильные пропуска',
};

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

function drawAddressee(doc: jsPDF, y: number, input: AccessPermitsPdfInput): number {
  const pageW = doc.internal.pageSize.getWidth();
  const contentW = pageW - R3_MARGIN * 2;
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(10);
  const lines = doc.splitTextToSize(
    `${input.clientName}${input.clientInn ? `, ИНН ${input.clientInn}` : ''}`,
    contentW / 2,
  );
  doc.text(lines, pageW - R3_MARGIN, y, { align: 'right' });
  return y + lines.length * 5 + 8;
}

function drawTitle(doc: jsPDF, y: number, title: string, subtitle?: string): number {
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(89, 89, 89);
  const lines = doc.splitTextToSize(title, pageW - R3_MARGIN * 2);
  doc.text(lines, pageW / 2, y, { align: 'center' });
  y += lines.length * 6;
  if (subtitle) {
    doc.setFontSize(10.5);
    const sub = doc.splitTextToSize(subtitle, pageW - R3_MARGIN * 2);
    doc.text(sub, pageW / 2, y, { align: 'center' });
    y += sub.length * 5;
  }
  doc.setTextColor(0, 0, 0);
  return y + 7;
}

function drawParagraphs(doc: jsPDF, y: number, paragraphs: string[]): number {
  const pageW = doc.internal.pageSize.getWidth();
  const contentW = pageW - R3_MARGIN * 2;
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  paragraphs.filter(Boolean).forEach((p) => {
    const lines = doc.splitTextToSize(p, contentW);
    doc.text(lines, R3_MARGIN, y, { align: 'justify', maxWidth: contentW });
    y += lines.length * 5 + 4;
  });
  return y;
}

function drawSignature(doc: jsPDF, y: number, withSeal = true): void {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const yy = Math.min(y + 10, pageH - 30);
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  doc.text(R3_COMPANY.signerTitle, R3_MARGIN, yy);
  doc.text(R3_COMPANY.signerName.join(' '), pageW - R3_MARGIN, yy, { align: 'right' });
  doc.setLineWidth(0.3);
  doc.line(R3_MARGIN + 45, yy + 1, pageW - R3_MARGIN - 60, yy + 1);
  if (withSeal) {
    doc.addImage(R3_SEAL_JPG, 'JPEG', pageW / 2 - 18, yy - 14, 36, 36);
  }
}

function objectLine(input: AccessPermitsPdfInput): string {
  return [input.objectTitle, input.address].filter(Boolean).join(', ') || '—';
}

/** Генерация одного из документов пакета «Пропуска и допуски». */
export function generateAccessPermitPdf(
  kind: AccessDocKind,
  input: AccessPermitsPdfInput,
): { blob: Blob; fileName: string } {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  registerR3Fonts(doc);
  const pageW = doc.internal.pageSize.getWidth();
  const contentW = pageW - R3_MARGIN * 2;
  const responsible = input.worksResponsible?.trim() || '________________________';
  const employees = splitLines(input.employees);
  const vehicles = normalizeAccessVehicles(input.vehicles);
  const obj = objectLine(input);
  let y: number;
  let fileName: string;

  if (kind === 'responsible_letter') {
    y = drawLetterhead(doc, `${input.requestNumber}-ОТВ`);
    y = drawAddressee(doc, y, input);
    y = drawTitle(
      doc,
      y,
      'ПИСЬМО',
      'об ответственном за производство работ',
    );
    y = drawParagraphs(doc, y, [
      `Настоящим ${R3_COMPANY.name} сообщает, что для выполнения работ на объекте ${obj} ответственным за производство работ, соблюдение требований охраны труда, пожарной безопасности и пропускного режима назначен: ${responsible}.`,
      'Просим обеспечить допуск указанного сотрудника на территорию объекта на весь период выполнения работ, а также согласовать с ним порядок и график производства работ.',
      employees.length
        ? `Состав рабочей группы, привлекаемой к выполнению работ, — ${employees.length} чел. (список прилагается).`
        : '',
    ]);
    drawSignature(doc, y);
    fileName = `Письмо_об_ответственном_${input.requestNumber}.pdf`;
  } else if (kind === 'responsible_order') {
    y = drawLetterhead(doc, `${input.requestNumber}-ПР`);
    y = drawTitle(
      doc,
      y,
      'ПРИКАЗ',
      'о назначении ответственного за производство работ',
    );
    y = drawParagraphs(doc, y, [
      `В целях обеспечения безопасного производства работ, соблюдения требований охраны труда, пожарной безопасности и пропускного режима на объекте ${obj}`,
    ]);
    doc.setFont('Roboto', 'bold');
    doc.setFontSize(11);
    doc.text('ПРИКАЗЫВАЮ:', R3_MARGIN, y);
    y += 7;
    y = drawParagraphs(doc, y, [
      `1. Назначить ответственным за производство работ на объекте ${obj} — ${responsible}.`,
      '2. Ответственному за производство работ обеспечить: соблюдение требований охраны труда и пожарной безопасности, ведение исполнительной документации, взаимодействие с представителями Заказчика и службой безопасности объекта.',
      '3. Контроль за исполнением настоящего приказа оставляю за собой.',
      `4. Приказ вступает в силу с ${ruDate(new Date())}`,
    ]);
    y += 6;
    doc.setFont('Roboto', 'normal');
    doc.setFontSize(10);
    doc.text('С приказом ознакомлен: ______________________ / ______________', R3_MARGIN, y);
    drawSignature(doc, y + 6);
    fileName = `Приказ_о_назначении_${input.requestNumber}.pdf`;
  } else if (kind === 'employees_list') {
    y = drawLetterhead(doc, `${input.requestNumber}-СП`);
    y = drawAddressee(doc, y, input);
    y = drawTitle(doc, y, 'СПИСОК СОТРУДНИКОВ НА ДОПУСК', `Объект: ${obj}`);
    y = drawParagraphs(doc, y, [
      `Просим оформить допуск на территорию объекта ${obj} следующим сотрудникам ${R3_COMPANY.name} для выполнения работ по проекту № ${input.requestNumber}.`,
    ]);
    autoTable(doc, {
      startY: y,
      margin: { left: R3_MARGIN, right: R3_MARGIN },
      head: [['№', 'ФИО сотрудника', 'Документ, удостоверяющий личность']],
      body: (employees.length ? employees : ['—']).map((name, i) => [
        String(i + 1),
        name,
        '',
      ]),
      styles: { font: 'Roboto', fontSize: 9.5, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.2 },
      headStyles: { font: 'Roboto', fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0] },
      columnStyles: { 0: { cellWidth: 12 }, 2: { cellWidth: contentW * 0.4 } },
    });
    const after = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
    y = drawParagraphs(doc, after + 8, [
      `Ответственный за производство работ: ${responsible}.`,
      `Контактный телефон: ${R3_COMPANY.phone}.`,
    ]);
    drawSignature(doc, y);
    fileName = `Список_сотрудников_${input.requestNumber}.pdf`;
  } else {
    y = drawLetterhead(doc, `${input.requestNumber}-АП`);
    y = drawAddressee(doc, y, input);
    y = drawTitle(doc, y, 'ЗАЯВКА НА АВТОМОБИЛЬНЫЕ ПРОПУСКА', `Объект: ${obj}`);
    y = drawParagraphs(doc, y, [
      `Просим оформить автомобильные пропуска для проезда на территорию объекта ${obj} в целях доставки оборудования и материалов и выполнения работ по проекту № ${input.requestNumber}.`,
    ]);
    autoTable(doc, {
      startY: y,
      margin: { left: R3_MARGIN, right: R3_MARGIN },
      head: [['№', 'Марка, модель', 'Госномер', 'Водитель']],
      body: vehicles.map((vehicle, i) => [String(i + 1), vehicle.make_model || '—', vehicle.plate, vehicle.driver]),
      styles: { font: 'Roboto', fontSize: 9.5, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.2 },
      headStyles: { font: 'Roboto', fontStyle: 'bold', fillColor: [217, 217, 217], textColor: [0, 0, 0] },
      columnStyles: { 0: { cellWidth: 12 } },
    });
    const after = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
    y = drawParagraphs(doc, after + 8, [
      `Ответственный за производство работ: ${responsible}.`,
      `Контактный телефон: ${R3_COMPANY.phone}.`,
    ]);
    drawSignature(doc, y);
    fileName = `Заявка_на_автопропуска_${input.requestNumber}.pdf`;
  }

  return { blob: doc.output('blob'), fileName };
}
