import jsPDF from 'jspdf';
import { R3_COMPANY, R3_MARGIN, fmtMoney, registerR3Fonts } from './pdf/r3-cp-layout';
import { R3_LOGO_PNG, R3_SEAL_JPG } from './assets/r3-brand';

export interface MonthlyClaimPdfInput {
  /** Номер ежемесячного проекта (ТО-2026-0001) */
  requestNumber: string;
  clientName: string;
  clientInn?: string;
  addresses: string[];
  /** Период, за который не поступила оплата */
  periodLabel: string;
  amount: number;
  /** Дата, до которой должна была поступить оплата */
  dueDate: Date;
  overdueDays: number;
}

const MONTH_GEN = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

const ruDate = (d: Date) => `${d.getDate()} ${MONTH_GEN[d.getMonth()]} ${d.getFullYear()} г.`;

/** Уведомление о приостановлении оказания услуг / претензия по дебиторке. */
export function generateMonthlyClaimPdf(input: MonthlyClaimPdfInput): {
  blob: Blob;
  fileName: string;
} {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  registerR3Fonts(doc);
  const pageW = doc.internal.pageSize.getWidth();
  const contentW = pageW - R3_MARGIN * 2;
  const today = new Date();
  let y = 16;

  // Шапка: логотип + реквизиты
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
  doc.text(`${ruDate(today)}   № ${input.requestNumber}-ПР`, R3_MARGIN, y);
  y += 10;

  // Адресат
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(10);
  const addressee = doc.splitTextToSize(
    `${input.clientName}${input.clientInn ? `, ИНН ${input.clientInn}` : ''}`,
    contentW / 2,
  );
  doc.text(addressee, pageW - R3_MARGIN, y, { align: 'right' });
  y += addressee.length * 5 + 8;

  // Заголовок
  doc.setFontSize(14);
  doc.setTextColor(89, 89, 89);
  doc.text('УВЕДОМЛЕНИЕ (ПРЕТЕНЗИЯ)', pageW / 2, y, { align: 'center' });
  y += 6;
  doc.setFontSize(11);
  doc.text('о приостановлении оказания услуг', pageW / 2, y, { align: 'center' });
  y += 11;

  // Текст
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);

  const paragraphs = [
    `В соответствии с условиями договора на техническое обслуживание систем сопряжения и предоставление каналов связи, ${R3_COMPANY.name} в полном объёме оказало услуги за период ${input.periodLabel}.`,
    `Оплата за указанный период в размере ${fmtMoney(input.amount)} должна была поступить не позднее ${ruDate(
      input.dueDate,
    )}. На дату составления настоящего уведомления оплата не поступила, просрочка составляет ${input.overdueDays} дн.`,
    input.addresses.length
      ? `Услуги оказываются по следующим объектам: ${input.addresses.join('; ')}.`
      : '',
    'Настоящим уведомляем о необходимости погасить задолженность в течение 5 (пяти) рабочих дней с даты получения уведомления. В случае непоступления оплаты оказание услуг по техническому обслуживанию и предоставлению каналов связи будет приостановлено до полного погашения задолженности, о чём будет уведомлено ГБУ «Система 112».',
    'Обращаем внимание, что приостановление оказания услуг не освобождает Заказчика от обязанности оплатить фактически оказанные услуги, а также от ответственности, предусмотренной договором.',
  ].filter(Boolean);

  paragraphs.forEach((p) => {
    const lines = doc.splitTextToSize(p, contentW);
    doc.text(lines, R3_MARGIN, y, { align: 'justify', maxWidth: contentW });
    y += lines.length * 5 + 4;
  });

  y += 8;

  // Подпись + печать
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(10);
  doc.text(R3_COMPANY.signerTitle, R3_MARGIN, y);
  doc.text(R3_COMPANY.signerName.join(' '), pageW - R3_MARGIN, y, { align: 'right' });
  doc.setLineWidth(0.3);
  doc.line(R3_MARGIN + 45, y + 1, pageW - R3_MARGIN - 60, y + 1);
  doc.addImage(R3_SEAL_JPG, 'JPEG', pageW / 2 - 18, y - 14, 36, 36);

  const fileName = `Уведомление_о_приостановке_${input.requestNumber}.pdf`;
  return { blob: doc.output('blob'), fileName };
}
