import jsPDF from 'jspdf';
import { R3_COMPANY, R3_MARGIN, fmtMoney, registerR3Fonts } from './pdf/r3-cp-layout';
import { R3_LOGO_PNG, R3_SEAL_JPG } from './assets/r3-brand';

export interface BgApplicationPdfInput {
  /** Номер проекта (например ЗАЯ-2026-0001) */
  requestNumber: string;
  /** Банк-гарант */
  bankName?: string;
  /** Сумма БГ */
  bgAmount?: number;
  /** Срок действия БГ (ISO) */
  bgValidUntil?: string;
  /** Реестровый номер закупки в ЕИС */
  tenderNumber?: string;
  /** Наименование закупки */
  tenderSubject?: string;
  /** Заказчик по контракту */
  customerName?: string;
  customerInn?: string;
  /** Цена контракта */
  contractPrice?: number;
  /** Объект и адрес */
  objectTitle?: string;
  address?: string;
}

const MONTH_GEN = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

const ruDate = (d: Date) => `${d.getDate()} ${MONTH_GEN[d.getMonth()]} ${d.getFullYear()} г.`;
const ruDateStr = (v?: string) => (v ? ruDate(new Date(v)) : '—');

/** Заявка в банк на выдачу банковской гарантии исполнения контракта. */
export function generateBgApplicationPdf(input: BgApplicationPdfInput): { blob: Blob; fileName: string } {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  registerR3Fonts(doc);
  const pageW = doc.internal.pageSize.getWidth();
  const contentW = pageW - R3_MARGIN * 2;
  const today = new Date();
  let y = 16;

  // ── Фирменный бланк ──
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
  doc.text(`${ruDate(today)}   № ${input.requestNumber}-БГ`, R3_MARGIN, y);
  y += 10;

  // Адресат — банк
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(10);
  const addressee = doc.splitTextToSize(input.bankName || 'В банк-гарант', contentW / 2);
  doc.text(addressee, pageW - R3_MARGIN, y, { align: 'right' });
  y += addressee.length * 5 + 8;

  doc.setFontSize(13);
  doc.setTextColor(89, 89, 89);
  doc.text('ЗАЯВКА', pageW / 2, y, { align: 'center' });
  y += 6;
  doc.setFontSize(10.5);
  const sub = doc.splitTextToSize('на выдачу банковской гарантии исполнения контракта', contentW);
  doc.text(sub, pageW / 2, y, { align: 'center' });
  y += sub.length * 5 + 7;
  doc.setTextColor(0, 0, 0);

  doc.setFont('Roboto', 'normal');
  doc.setFontSize(10);
  const intro = doc.splitTextToSize(
    `${R3_COMPANY.name} просит рассмотреть возможность выдачи банковской гарантии исполнения контракта, заключаемого по результатам закупочной процедуры. Сведения для рассмотрения заявки приведены ниже.`,
    contentW,
  );
  doc.text(intro, R3_MARGIN, y, { align: 'justify', maxWidth: contentW });
  y += intro.length * 5 + 5;

  // ── Таблица параметров ──
  const rows: [string, string][] = [
    ['Принципал', `${R3_COMPANY.name}, ИНН ${R3_COMPANY.inn}, КПП ${R3_COMPANY.kpp}`],
    ['Бенефициар (заказчик)', [input.customerName, input.customerInn ? `ИНН ${input.customerInn}` : ''].filter(Boolean).join(', ') || '—'],
    ['Закупка (реестровый №)', input.tenderNumber || '—'],
    ['Предмет закупки', input.tenderSubject || input.objectTitle || '—'],
    ['Объект', [input.objectTitle, input.address].filter(Boolean).join(', ') || '—'],
    ['Цена контракта', input.contractPrice ? `${fmtMoney(input.contractPrice)}` : '—'],
    ['Требуемая сумма гарантии', input.bgAmount ? `${fmtMoney(input.bgAmount)}` : '—'],
    ['Срок действия гарантии', ruDateStr(input.bgValidUntil)],
    ['Внутренний номер проекта', input.requestNumber],
  ];

  const labelW = 62;
  const rowPad = 2;
  rows.forEach(([label, value]) => {
    const valueLines = doc.splitTextToSize(value, contentW - labelW - 4);
    const h = Math.max(7, valueLines.length * 4.6 + rowPad * 2);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.2);
    doc.rect(R3_MARGIN, y, labelW, h);
    doc.rect(R3_MARGIN + labelW, y, contentW - labelW, h);
    doc.setFont('Roboto', 'normal');
    doc.setFontSize(9);
    const labelLines = doc.splitTextToSize(label, labelW - 4);
    doc.text(labelLines, R3_MARGIN + 2, y + 4.8);
    doc.setFont('Roboto', 'bold');
    doc.text(valueLines, R3_MARGIN + labelW + 2, y + 4.8);
    doc.setFont('Roboto', 'normal');
    y += h;
  });
  y += 6;

  const outro = [
    'К заявке прилагаются: карточка предприятия, копии учредительных документов, бухгалтерская отчётность за последний отчётный период, проект контракта (извещение о закупке), сведения о ранее выданных гарантиях.',
    'Просим сообщить размер комиссии за выдачу гарантии и срок её оформления. Контактное лицо по заявке — бухгалтерия, реквизиты для связи указаны в бланке.',
  ];
  doc.setFontSize(10);
  outro.forEach((p) => {
    const lines = doc.splitTextToSize(p, contentW);
    doc.text(lines, R3_MARGIN, y, { align: 'justify', maxWidth: contentW });
    y += lines.length * 5 + 4;
  });

  const pageH = doc.internal.pageSize.getHeight();
  const sy = Math.min(y + 10, pageH - 30);
  doc.text(R3_COMPANY.signerTitle, R3_MARGIN, sy);
  doc.text(R3_COMPANY.signerName.join(' '), pageW - R3_MARGIN, sy, { align: 'right' });
  doc.setLineWidth(0.3);
  doc.line(R3_MARGIN + 45, sy + 1, pageW - R3_MARGIN - 60, sy + 1);
  doc.addImage(R3_SEAL_JPG, 'JPEG', pageW / 2 - 18, sy - 14, 36, 36);

  return { blob: doc.output('blob'), fileName: `Заявка_на_БГ_${input.requestNumber}.pdf` };
}
