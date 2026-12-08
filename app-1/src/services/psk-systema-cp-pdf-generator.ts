import jsPDF from 'jspdf';
import autoTable, { type CellDef, type RowInput } from 'jspdf-autotable';
import { fmtMoney, registerR3Fonts } from './pdf/r3-cp-layout';
import { PSK_SYSTEMA_LOGO_JPG, PSK_SYSTEMA_SIGNATURE_STAMP_JPG } from './assets/psk-systema-cp-brand';
import { cpRecipientLines, type CpRecipient } from '@/lib/cp-recipient';
import { buildPeriodCells } from '@/lib/cp-periods';
import type { CpTotalRow } from '@/lib/cp-constructor';

export interface PskSystemaCpLine {
  address: string;
  name: string;
  term: string;
  quantity: number;
  unit: string;
  price: number;
  /** Раздел КП (блок по системе); печатается заголовком над позициями. */
  section?: string;
  /** Дата периода предоставления (YYYY-MM-DD); нужна для объединения ячеек. */
  periodDate?: string;
}

export interface PskSystemaCpData {
  outgoingNumber: string;
  date: string;
  incomingNumber: string;
  incomingDate: string;
  addresses: string;
  section: string;
  lines: PskSystemaCpLine[];
  totalRows?: CpTotalRow[];
  validityMonths: number;
  /** Заказчик и контактное лицо — печатаются в правом верхнем углу. */
  recipient?: CpRecipient;
  /** Объединять позиции с одинаковой датой периода. */
  mergePeriods?: boolean;
}

const COMPANY = {
  name: 'ООО «ПСК СИСТЕМА»',
  address: '123001, г. Москва, Трёхпрудный пер., д. 11/13, стр. 2, этаж 1, пом. II, комната 3, офис 3',
  details: 'ОГРН 1087746855382, ИНН 7701792910, КПП 771001001, psksystema@gmail.com',
};

function drawBrand(doc: jsPDF): void {
  // The JPEG contains the exact logo and slogan from the source CP. Keep its
  // white background: it is part of the original fragment and matches the page.
  doc.addImage(PSK_SYSTEMA_LOGO_JPG, 'JPEG', 52.5, 0, 105, 33.72);
  doc.setDrawColor(0); doc.setLineWidth(0.7); doc.line(15, 32, 195, 32); doc.line(15, 40, 195, 40);
  doc.setFontSize(9); doc.setTextColor(0, 0, 0);
  doc.text(COMPANY.address, 105, 36.5, { align: 'center' });
  doc.text(COMPANY.details, 105, 44.5, { align: 'center' });
}

export function generatePskSystemaCpPdf(data: PskSystemaCpData): Blob {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  registerR3Fonts(doc);
  drawBrand(doc);
  doc.setFontSize(9);
  doc.text(`Исх № ${data.outgoingNumber}`, 25, 51);
  doc.line(25, 53, 67, 53);
  doc.text(`от ${data.date}`, 25, 58);
  doc.line(25, 60, 67, 60);
  doc.text(`На вх.№ ${data.incomingNumber || '—'} от ${data.incomingDate || '—'}`, 25, 65);

  if (data.recipient) {
    let rightY = 51;
    doc.setFontSize(8);
    cpRecipientLines(data.recipient).forEach((line, index) => {
      if (rightY > 74) return;
      doc.setFont('Roboto', index === 0 ? 'bold' : 'normal');
      doc.splitTextToSize(line, 82).forEach((part) => {
        if (rightY > 74) return;
        doc.text(part, 195, rightY, { align: 'right' });
        rightY += 3.6;
      });
    });
    doc.setFont('Roboto', 'normal');
  }

  doc.setFont('Roboto', 'bold'); doc.setFontSize(14); doc.text('Коммерческое предложение', 105, 78, { align: 'center' });
  doc.setFont('Roboto', 'normal'); doc.setFontSize(10);
  doc.text('Направляем вам Коммерческое предложение на выполнение работ:', 15, 87);

  // Позиции идут блоками: заголовок блока печатается один раз перед своими
  // строками, нумерация остаётся сквозной по всему предложению.
  const rows: RowInput[] = [];
  // Ячейку периода объединяем только внутри одного раздела и адреса.
  const periodCells = buildPeriodCells(
    data.lines.map((line) => ({
      periodDate: line.periodDate,
      siteId: `${line.section ?? ''}\u0000${line.address ?? ''}`,
    })),
    { merge: data.mergePeriods !== false },
  );
  let position = 0;
  let currentSection: string | undefined;
  data.lines.forEach((line, index) => {
    if (line.section && line.section !== currentSection) {
      currentSection = line.section;
      rows.push([
        { content: line.section, colSpan: 6, styles: { fontStyle: 'bold', halign: 'center' } },
      ]);
    }
    position += 1;
    const periodCell = periodCells[index];
    const cells: CellDef[] = [
      { content: String(position), styles: { halign: 'center' } },
      { content: line.address || data.addresses, styles: { halign: 'center' } },
      { content: line.name, styles: { halign: 'center' } },
    ];
    // Покрытые строки не печатают свою ячейку: rowSpan тянется с первой строки.
    if (!periodCell.covered) {
      cells.push({
        content: line.term,
        ...(periodCell.span > 1 ? { rowSpan: periodCell.span } : {}),
        styles: { halign: 'center' },
      });
    }
    cells.push(
      { content: `${line.quantity}/${line.unit}`, styles: { halign: 'center' } },
      { content: fmtMoney(line.quantity * line.price), styles: { halign: 'right' } },
    );
    rows.push(cells);
  });
  const totalRows = data.totalRows ?? [{
    label: `ВСЕГО, за ${data.section.toLowerCase()} за 1 объект`,
    amount: data.lines.reduce((sum, line) => sum + line.quantity * line.price, 0),
    isFinal: true,
  }];
  totalRows.forEach(({ label, amount, isFinal }) => {
    const fillColor: [number, number, number] = isFinal ? [220, 220, 220] : [255, 255, 255];
    rows.push([
      { content: '', styles: { fillColor } },
      { content: label, colSpan: 4, styles: { fillColor, fontStyle: 'bold', halign: 'right' } },
      { content: fmtMoney(amount), styles: { fillColor, fontStyle: 'bold', halign: 'right' } },
    ]);
  });
  autoTable(doc, {
    startY: 91,
    margin: { left: 15, right: 15 },
    head: [[{ content: data.section, colSpan: 6, styles: { halign: 'center' } }], ['№', 'Адрес', 'Наименование работ', 'Срок', 'Кол-во/ед. изм.', 'Сумма']],
    body: rows,
    theme: 'grid',
    styles: { font: 'Roboto', fontSize: 8, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.25, valign: 'middle' },
    headStyles: { font: 'Roboto', fontStyle: 'bold', fillColor: [255, 255, 255], textColor: [0, 0, 0], halign: 'center' },
    columnStyles: { 0: { cellWidth: 12 }, 1: { cellWidth: 43 }, 2: { cellWidth: 48 }, 3: { cellWidth: 24 }, 4: { cellWidth: 25 }, 5: { cellWidth: 28 } },
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let y = (doc as any).lastAutoTable.finalY + 5;
  if (y + 57 > doc.internal.pageSize.getHeight() - 10) {
    doc.addPage();
    y = 15;
  }
  doc.setFontSize(10);
  doc.text(`Срок действия коммерческого предложения: ${data.validityMonths} месяца.`, 15, y);
  doc.text('ООО «ПСК СИСТЕМА» применяет УСН и не является плательщиком НДС на основании пункта 2 статьи 346.11 НК РФ', 15, y + 6, { maxWidth: 180 });
  doc.text('Генеральный директор', 15, y + 28);
  doc.text('Дробчук', 160, y + 28); doc.text('Евгений Викторович', 160, y + 34);
  // Keep the signature/stamp between the role and the signer's name, as in the
  // source CP, instead of drawing a placeholder seal.
  doc.addImage(PSK_SYSTEMA_SIGNATURE_STAMP_JPG, 'JPEG', 78, y + 9, 60, 47.51);
  return doc.output('blob');
}

