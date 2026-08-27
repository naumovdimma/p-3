import jsPDF from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import { R3_LOGO_PNG, R3_SEAL_JPG } from './assets/r3-brand';
import {
  R3_COMPANY,
  R3_MARGIN,
  R3_GREY_FILL,
  fmtMoney,
  registerR3Fonts,
} from './pdf/r3-cp-layout';
import { rubInWords } from './rub-in-words';

/** Банковские реквизиты продавца — редактируются в модалке формирования счёта. */
export interface BankDetails {
  account: string;
  bank_name: string;
  corr_account: string;
  bik: string;
}

export const R3_BANK_DEFAULTS: BankDetails = {
  account: '',
  bank_name: '',
  corr_account: '',
  bik: '',
};

export interface InvoiceLine {
  id: string;
  name: string;
  unit: string;
  qty: number;
  price: number;
}

export interface InvoiceData {
  /** Номер счёта, например «ЛП60406» */
  number: string;
  /** ISO-дата счёта */
  date: string;
  /** Договор-основание */
  contract_number?: string;
  contract_date?: string;
  /** Плательщик — набор реквизитов как у поставщика */
  buyer_name: string;
  buyer_inn?: string;
  buyer_kpp?: string;
  buyer_ogrn?: string;
  buyer_address?: string;
  buyer_phone?: string;
  buyer_email?: string;
  buyer_account?: string;
  buyer_bank_name?: string;
  buyer_corr_account?: string;
  buyer_bik?: string;
  /** Реквизиты продавца */
  bank: BankDetails;

  /** Ставка НДС в процентах (0 — без НДС) */
  vat_percent: number;
  /** Срок оплаты счёта в календарных днях */
  payment_days: number;
  lines: InvoiceLine[];
  /** Дополнительные условия, печатаются перед подписью */
  note?: string;
}

export function invoiceTotals(data: InvoiceData) {
  const total = data.lines.reduce((s, l) => s + l.qty * l.price, 0);
  const vat = data.vat_percent > 0 ? (total * data.vat_percent) / (100 + data.vat_percent) : 0;
  return { total, vat };
}

export function makeInvoiceFileName(data: InvoiceData): string {
  const safeNumber = (data.number || 'без-номера').replace(/[\\/:*?"<>|]+/g, '_');
  return `Счёт_№_${safeNumber}_от_${formatDate(data.date).replace(/\./g, '.')}.pdf`;
}

function formatDate(iso: string): string {
  const d = iso ? new Date(iso) : new Date();
  return Number.isNaN(d.getTime()) ? new Date().toLocaleDateString('ru-RU') : d.toLocaleDateString('ru-RU');
}

function labelledLines(doc: jsPDF, x: number, y: number, lines: string[], lineHeight = 4.3): number {
  for (const line of lines) {
    doc.text(line, x, y);
    y += lineHeight;
  }
  return y;
}

/** Счёт на оплату на фирменном бланке ООО «Р-3 ГРУП». */
export function generateInvoicePdf(data: InvoiceData): Blob {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  registerR3Fonts(doc);

  const pageW = doc.internal.pageSize.getWidth();
  const contentW = pageW - R3_MARGIN * 2;
  const rightCol = R3_MARGIN + contentW / 2 + 4;
  let y = 16;

  // ── Логотип + заголовок ──
  doc.addImage(R3_LOGO_PNG, 'PNG', R3_MARGIN, y, 26, 17.9);

  doc.setFont('Roboto', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(0, 0, 0);
  doc.text(`Счёт № ${data.number || '—'}`, pageW - R3_MARGIN, y + 7, { align: 'right' });
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(10);
  doc.text(`от ${formatDate(data.date)}`, pageW - R3_MARGIN, y + 13.5, { align: 'right' });
  if (data.contract_number) {
    doc.setFontSize(9);
    doc.setTextColor(89, 89, 89);
    const suffix = data.contract_date ? ` от ${formatDate(data.contract_date)}` : '';
    doc.text(`по Договору № ${data.contract_number}${suffix}`, pageW - R3_MARGIN, y + 19, { align: 'right' });
    doc.setTextColor(0, 0, 0);
  }
  y += 24;

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.4);
  doc.line(R3_MARGIN, y, pageW - R3_MARGIN, y);
  y += 6;

  // ── Продавец / Покупатель ──
  const blockTop = y;
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(9.5);
  doc.text('Поставщик', R3_MARGIN, y);
  doc.text('Покупатель', rightCol, y);
  y += 5;

  doc.setFontSize(9);
  doc.text(R3_COMPANY.name, R3_MARGIN, y);
  const buyerName = doc.splitTextToSize(data.buyer_name || '—', contentW / 2 - 6);
  doc.text(buyerName, rightCol, y);

  doc.setFont('Roboto', 'normal');
  let leftY = y + 5;
  leftY = labelledLines(doc, R3_MARGIN, leftY, [
    `ИНН ${R3_COMPANY.inn}    КПП ${R3_COMPANY.kpp}`,
    `ОГРН ${R3_COMPANY.ogrn}`,
    ...R3_COMPANY.addressLines,
    `тел. ${R3_COMPANY.phone}`,
    `e-mail: ${R3_COMPANY.email}`,
  ]);

  const bank = data.bank;
  const bankLines = [
    bank.account ? `р/с: ${bank.account}` : '',
    bank.bank_name || '',
    bank.corr_account ? `к/с: ${bank.corr_account}` : '',
    bank.bik ? `БИК: ${bank.bik}` : '',
  ].filter(Boolean);
  if (bankLines.length) {
    leftY += 1.5;
    leftY = labelledLines(doc, R3_MARGIN, leftY, bankLines);
  }

  let rightY = y + buyerName.length * 4.3 + 0.7;
  const buyerBank = [
    data.buyer_account ? `р/с: ${data.buyer_account}` : '',
    data.buyer_bank_name || '',
    data.buyer_corr_account ? `к/с: ${data.buyer_corr_account}` : '',
    data.buyer_bik ? `БИК: ${data.buyer_bik}` : '',
  ].filter(Boolean);
  const buyerLines = [
    [data.buyer_inn ? `ИНН ${data.buyer_inn}` : '', data.buyer_kpp ? `КПП ${data.buyer_kpp}` : ''].filter(Boolean).join('    '),
    data.buyer_ogrn ? `ОГРН ${data.buyer_ogrn}` : '',
    ...doc.splitTextToSize(data.buyer_address || '', contentW / 2 - 6),
    data.buyer_phone ? `тел. ${data.buyer_phone}` : '',
    data.buyer_email ? `e-mail: ${data.buyer_email}` : '',
  ].filter(Boolean);
  rightY = labelledLines(doc, rightCol, rightY, buyerLines);
  if (buyerBank.length) {
    rightY += 1.5;
    rightY = labelledLines(doc, rightCol, rightY, buyerBank);
  }


  y = Math.max(leftY, rightY) + 2;
  doc.setDrawColor(150, 150, 150);
  doc.setLineWidth(0.2);
  doc.line(pageW / 2, blockTop - 4, pageW / 2, y - 3);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.4);
  doc.line(R3_MARGIN, y, pageW - R3_MARGIN, y);
  y += 7;

  // ── Таблица позиций ──
  const { total, vat } = invoiceTotals(data);
  const body: RowInput[] = data.lines.map((l, i) => [
    { content: String(i + 1), styles: { halign: 'center' as const } },
    { content: l.name },
    { content: l.unit || '—', styles: { halign: 'center' as const } },
    { content: String(l.qty), styles: { halign: 'center' as const } },
    { content: fmtMoney(l.price), styles: { halign: 'right' as const } },
    { content: fmtMoney(l.qty * l.price), styles: { halign: 'right' as const } },
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: R3_MARGIN, right: R3_MARGIN },
    head: [['№', 'Наименование товара / работы', 'Ед.', 'Кол-во', 'Цена, ₽', 'Сумма, ₽']],
    body,
    theme: 'grid',
    styles: { font: 'Roboto', fontSize: 8.5, cellPadding: 1.8, lineColor: [0, 0, 0], lineWidth: 0.15, textColor: [0, 0, 0], valign: 'middle' },
    headStyles: { font: 'Roboto', fontStyle: 'bold', fillColor: R3_GREY_FILL, textColor: [0, 0, 0], halign: 'center', fontSize: 8.5 },
    columnStyles: {
      0: { cellWidth: 9 },
      2: { cellWidth: 16 },
      3: { cellWidth: 16 },
      4: { cellWidth: 26 },
      5: { cellWidth: 28 },
    },
  });

  // @ts-expect-error jspdf-autotable расширяет doc во время выполнения
  y = (doc.lastAutoTable?.finalY ?? y) + 6;

  const pageH = doc.internal.pageSize.getHeight();
  const ensure = (needed: number) => {
    if (y + needed > pageH - 14) {
      doc.addPage();
      y = 20;
    }
  };

  // ── Итоги ──
  ensure(24);
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(10);
  doc.text('Итого:', pageW - R3_MARGIN - 34, y, { align: 'right' });
  doc.text(fmtMoney(total), pageW - R3_MARGIN, y, { align: 'right' });
  y += 5.5;
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(9);
  doc.text(
    data.vat_percent > 0 ? `в т.ч. НДС ${data.vat_percent}%:` : 'НДС не облагается:',
    pageW - R3_MARGIN - 34,
    y,
    { align: 'right' },
  );
  doc.text(fmtMoney(vat), pageW - R3_MARGIN, y, { align: 'right' });
  y += 8;

  ensure(16);
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(9.5);
  const wordsLines = doc.splitTextToSize(`Всего к оплате: ${rubInWords(total)}`, contentW);
  doc.text(wordsLines, R3_MARGIN, y);
  y += wordsLines.length * 4.6 + 5;

  // ── Условия ──
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(8.5);
  const conditions = [
    `Оплата счёта производится в срок не позднее ${data.payment_days} (${rubInWords(data.payment_days).split(' ')[0].toLowerCase()}) календарных дней с даты выставления. Днём оплаты считается день поступления денежных средств на расчётный счёт Поставщика.`,
    data.contract_number
      ? `Счёт выставлен в рамках Договора № ${data.contract_number}${data.contract_date ? ` от ${formatDate(data.contract_date)}` : ''} и является его неотъемлемой частью.`
      : 'Счёт является офертой; акцептом счёта является его оплата Покупателем в установленный срок.',
    data.note || '',
  ].filter(Boolean);
  conditions.forEach((c) => {
    const lines = doc.splitTextToSize(c, contentW);
    ensure(lines.length * 4 + 2);
    doc.text(lines, R3_MARGIN, y, { align: 'justify', maxWidth: contentW });
    y += lines.length * 4 + 2.5;
  });

  // ── Подпись и печать ──
  y += 6;
  ensure(46);
  const sealW = 42;
  doc.addImage(R3_SEAL_JPG, 'JPEG', pageW / 2 - sealW / 2, y - 4, sealW, sealW * 0.895);
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(9.5);
  doc.text(R3_COMPANY.signerTitle, R3_MARGIN, y + 12);
  let ny = y + 12;
  for (const part of R3_COMPANY.signerName) {
    doc.text(part, pageW - R3_MARGIN - 28, ny);
    ny += 5;
  }

  return doc.output('blob');
}
