import jsPDF from 'jspdf';
import { R3_COMPANY, R3_MARGIN, fmtMoney, registerR3Fonts } from './pdf/r3-cp-layout';
import { R3_LOGO_PNG, R3_SEAL_JPG } from './assets/r3-brand';

export type SupplierClaimKind = 'delivery_overdue' | 'acceptance_defects';

export interface SupplierClaimPdfInput {
  /** Номер проекта (например ЗАЯ-2026-0001) */
  requestNumber: string;
  supplierName: string;
  /** Сумма закупки по КП поставщика */
  amount?: number;
  address: string;
  objectTitle?: string;
  /** Дата оплаты поставщику */
  paidAt?: string;
  /** Ожидаемая дата поставки */
  expectedAt?: string;
  /** Просрочка в днях (для kind = delivery_overdue) */
  overdueDays?: number;
  /** Замечания приёмки (для kind = acceptance_defects) */
  defects?: string;
}

const MONTH_GEN = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

const ruDate = (d: Date) => `${d.getDate()} ${MONTH_GEN[d.getMonth()]} ${d.getFullYear()} г.`;
const ruDateStr = (v?: string) => (v ? ruDate(new Date(v)) : '—');

export const SUPPLIER_CLAIM_LABELS: Record<SupplierClaimKind, string> = {
  delivery_overdue: 'Претензия по срокам поставки',
  acceptance_defects: 'Претензия по качеству/комплектности поставки',
};

export function generateSupplierClaimPdf(
  kind: SupplierClaimKind,
  input: SupplierClaimPdfInput,
): { blob: Blob; fileName: string } {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  registerR3Fonts(doc);
  const pageW = doc.internal.pageSize.getWidth();
  const contentW = pageW - R3_MARGIN * 2;
  const today = new Date();
  let y = 16;

  // Фирменный бланк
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
  const suffix = kind === 'delivery_overdue' ? 'ПС' : 'ПК';
  doc.text(`${ruDate(today)}   № ${input.requestNumber}-${suffix}`, R3_MARGIN, y);
  y += 10;

  // Адресат — поставщик
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(10);
  const addressee = doc.splitTextToSize(input.supplierName, contentW / 2);
  doc.text(addressee, pageW - R3_MARGIN, y, { align: 'right' });
  y += addressee.length * 5 + 8;

  doc.setFontSize(13);
  doc.setTextColor(89, 89, 89);
  doc.text('ПРЕТЕНЗИЯ', pageW / 2, y, { align: 'center' });
  y += 6;
  doc.setFontSize(10.5);
  const sub = doc.splitTextToSize(
    kind === 'delivery_overdue'
      ? 'о нарушении срока поставки оборудования'
      : 'о ненадлежащем качестве / комплектности поставленного оборудования',
    contentW,
  );
  doc.text(sub, pageW / 2, y, { align: 'center' });
  y += sub.length * 5 + 7;
  doc.setTextColor(0, 0, 0);

  const objLine = [input.objectTitle, input.address].filter(Boolean).join(', ') || '—';
  const paragraphs = kind === 'delivery_overdue'
    ? [
      `${R3_COMPANY.name} произвело оплату оборудования по счёту в рамках проекта № ${input.requestNumber} (объект: ${objLine})${input.amount ? ` на сумму ${fmtMoney(input.amount)} руб.` : ''}. Дата оплаты: ${ruDateStr(input.paidAt)}.`,
      `Срок поставки был согласован — ${ruDateStr(input.expectedAt)}. На дату составления настоящей претензии оборудование не поставлено. Просрочка составляет ${input.overdueDays ?? 0} календарных дн.`,
      'Нарушение срока поставки влечёт срыв графика производства работ на объекте Заказчика и применение к нам договорной неустойки.',
      'Требуем в течение 3 (трёх) рабочих дней с даты получения настоящей претензии поставить оборудование в полном объёме либо возвратить уплаченные денежные средства. В противном случае будем вынуждены начислить неустойку и обратиться за защитой своих прав в судебном порядке.',
    ]
    : [
      `В рамках проекта № ${input.requestNumber} (объект: ${objLine}) ${input.supplierName} поставило оборудование${input.amount ? ` на сумму ${fmtMoney(input.amount)} руб.` : ''}. Дата поставки: ${ruDateStr(input.expectedAt)}.`,
      'При приёмке оборудования выявлены следующие несоответствия:',
      (input.defects || '—'),
      'Указанные несоответствия препятствуют использованию оборудования по назначению и выполнению работ на объекте Заказчика.',
      'Требуем в течение 5 (пяти) рабочих дней с даты получения настоящей претензии допоставить недостающее оборудование и/или заменить оборудование ненадлежащего качества, либо возвратить уплаченные денежные средства в соответствующей части.',
    ];

  doc.setFont('Roboto', 'normal');
  doc.setFontSize(10);
  paragraphs.filter(Boolean).forEach((p) => {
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

  const base = kind === 'delivery_overdue' ? 'Претензия_срок_поставки' : 'Претензия_качество_поставки';
  return { blob: doc.output('blob'), fileName: `${base}_${input.requestNumber}.pdf` };
}
