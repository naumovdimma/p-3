import jsPDF from 'jspdf';
import { ROBOTO_REGULAR } from '../fonts/roboto-regular';
import { ROBOTO_BOLD } from '../fonts/roboto-bold';
import { R3_LOGO_PNG, R3_SEAL_JPG } from '../assets/r3-brand';

/** Фирменные реквизиты ООО «Р-3 ГРУП» — как в бумажном КП. */
export const R3_COMPANY = {
  name: 'ООО «Р-3 ГРУП»',
  ogrn: '1197746201641',
  inn: '7719489288',
  kpp: '771901001',
  addressLines: ['105484, РФ, г. Москва, ул. 16-я Парковая,', 'д.26, корпус 5, этаж 2, офис 5207'],
  email: 'inbox.r3group@yandex.ru',
  phone: '+7-993-597-55-01',
  signerTitle: 'Управляющий ИП',
  signerName: ['Харитонова', 'Елизавета', 'Равильевна'],
};

export const R3_MARGIN = 15;
export const R3_GREY_FILL: [number, number, number] = [217, 217, 217];
export const R3_BORDER: [number, number, number] = [0, 0, 0];

export function registerR3Fonts(doc: jsPDF) {
  doc.addFileToVFS('Roboto-Regular.ttf', ROBOTO_REGULAR);
  doc.addFont('Roboto-Regular.ttf', 'Roboto', 'normal');
  doc.addFileToVFS('Roboto-Bold.ttf', ROBOTO_BOLD);
  doc.addFont('Roboto-Bold.ttf', 'Roboto', 'bold');
  doc.setFont('Roboto', 'normal');
}

export function fmtMoney(n: number): string {
  return `${new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)} \u20BD`;
}

/**
 * Шапка фирменного КП: логотип, реквизиты по центру левой колонки, дата/номер,
 * заголовок «КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ» и вводный абзац.
 * Возвращает Y-координату для дальнейшего контента.
 */
export interface R3CompanyRequisites {
  name: string;
  ogrn: string;
  inn: string;
  kpp: string;
  addressLines: string[];
  email: string;
  phone: string;
  signerTitle: string;
  signerName: string[];
}

export function drawR3Header(
  doc: jsPDF,
  opts: {
    docNumber: string;
    date?: string;
    intro: string;
    /** Заказчик и его контактное лицо — печатаются в правом верхнем углу. */
    customerLines?: string[];
    /** Крупный заголовок документа; по умолчанию «КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ». */
    title?: string;
    copyIndex?: number;
    copyCount?: number;
    /** Реквизиты юр. лица, от которого выставляется документ (по умолчанию Р-3 ГРУП) */
    company?: R3CompanyRequisites;
  },
): number {
  const company = opts.company ?? R3_COMPANY;
  const pageW = doc.internal.pageSize.getWidth();
  const blockCenter = R3_MARGIN + 45;
  let y = 18;

  // Логотип
  doc.addImage(R3_LOGO_PNG, 'PNG', blockCenter - 15, y, 30, 20.7);
  y += 26;

  doc.setFont('Roboto', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  doc.text(company.name, blockCenter, y, { align: 'center' });
  y += 5;

  doc.setFont('Roboto', 'normal');
  doc.setFontSize(9);
  const info = [
    `ОГРН ${company.ogrn}; ИНН ${company.inn}`,
    `КПП ${company.kpp}`,
    ...company.addressLines,
    `e-mail: ${company.email}`,
  ];
  for (const line of info) {
    doc.text(line, blockCenter, y, { align: 'center' });
    y += 4.6;
  }

  // Получатель — справа сверху, чтобы не попадать в заголовок таблицы.
  if (opts.customerLines?.length) {
    const rightX = pageW - R3_MARGIN;
    let rightY = 18;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(8);
    opts.customerLines.forEach((line, index) => {
      doc.setFont('Roboto', index === 0 ? 'bold' : 'normal');
      doc.splitTextToSize(line, 78).forEach((part: string) => {
        doc.text(part, rightX, rightY, { align: 'right' });
        rightY += 3.6;
      });
    });
    doc.setFont('Roboto', 'normal');
    doc.setFontSize(9);
  }

  // Дата и номер с подчёркиванием
  const dateLine = `${opts.date || new Date().toLocaleDateString('ru-RU')} г.  № ${opts.docNumber}`;
  doc.text(dateLine, blockCenter, y, { align: 'center' });
  const dw = doc.getTextWidth(dateLine);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.3);
  doc.line(blockCenter - dw / 2 - 2, y + 1.4, blockCenter + dw / 2 + 2, y + 1.4);
  y += 13;

  // Заголовок
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(21);
  doc.setTextColor(89, 89, 89);
  doc.text(opts.title?.trim() || 'КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ', pageW / 2, y, { align: 'center' });
  y += 9;

  if (opts.copyCount && opts.copyCount > 1) {
    doc.setFont('Roboto', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(120, 120, 120);
    doc.text(`Экземпляр ${opts.copyIndex} из ${opts.copyCount}`, pageW / 2, y, { align: 'center' });
    y += 6;
  }

  // Вводный абзац (по ширине)
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  const lines = doc.splitTextToSize(opts.intro, pageW - R3_MARGIN * 2);
  doc.text(lines, R3_MARGIN, y, { align: 'justify', maxWidth: pageW - R3_MARGIN * 2 });
  y += lines.length * 4.8 + 5;

  doc.text('Стоимость работ включает в себя:', R3_MARGIN, y);
  y += 3;

  return y;
}

/** Примечания, телефон и блок подписи с печатью. */
export function drawR3Footer(
  doc: jsPDF,
  startY: number,
  notes: string[],
  companyOverride?: R3CompanyRequisites,
): void {
  const company = companyOverride ?? R3_COMPANY;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  let y = startY + 5;

  const ensure = (needed: number) => {
    if (y + needed > pageH - 12) {
      doc.addPage();
      y = 20;
    }
  };

  // Примечания + подпись печатаются одним блоком — не разрываем их между страницами
  const notesHeight = notes.reduce(
    (acc, n) => acc + doc.splitTextToSize(`1. ${n}`, pageW - R3_MARGIN * 2).length * 4.4 + 2,
    0,
  );
  if (y + notesHeight + 62 > pageH - 12) {
    doc.addPage();
    y = 20;
  }

  if (notes.length > 0) {
    doc.setFont('Roboto', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(0, 0, 0);
    ensure(8);
    doc.text('Примечания:', R3_MARGIN, y);
    y += 5;

    doc.setFont('Roboto', 'normal');
    notes.forEach((n, i) => {
      const lines = doc.splitTextToSize(`${i + 1}. ${n}`, pageW - R3_MARGIN * 2);
      ensure(lines.length * 4.4 + 2);
      doc.text(lines, R3_MARGIN, y);
      y += lines.length * 4.4 + 2;
    });

    y += 3;
  }
  ensure(10);
  doc.setFont('Roboto', 'bold');
  doc.text(`тел. ${company.phone}`, R3_MARGIN, y);
  y += 10;

  // Блок подписи: должность слева, печать по центру, ФИО справа
  ensure(45);
  const sealW = 45;
  doc.addImage(R3_SEAL_JPG, 'JPEG', pageW / 2 - sealW / 2, y - 6, sealW, sealW * 0.895);
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(10);
  doc.text(company.signerTitle, R3_MARGIN + 15, y + 12);
  let ny = y + 12;
  for (const part of company.signerName) {
    doc.text(part, pageW - R3_MARGIN - 30, ny);
    ny += 5.5;
  }
}
