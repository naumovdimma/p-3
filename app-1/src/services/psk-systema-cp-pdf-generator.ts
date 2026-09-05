import jsPDF from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import { fmtMoney, registerR3Fonts } from './pdf/r3-cp-layout';

export interface PskSystemaCpLine {
  address: string;
  name: string;
  term: string;
  quantity: number;
  unit: string;
  price: number;
}

export interface PskSystemaCpData {
  outgoingNumber: string;
  date: string;
  incomingNumber: string;
  incomingDate: string;
  addresses: string;
  section: string;
  lines: PskSystemaCpLine[];
  validityMonths: number;
}

const COMPANY = {
  name: 'ООО «ПСК СИСТЕМА»',
  address: '123001, г. Москва, Трёхпрудный пер., д. 11/13, стр. 2, этаж 1, пом. II, комната 3, офис 3',
  details: 'ОГРН 1087746855382, ИНН 7701792910, КПП 771001001, psksystema@gmail.com',
};

function drawBrand(doc: jsPDF): void {
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(24);
  doc.setTextColor(105, 112, 120);
  doc.text('ПСК СИСТЕМА', 102, 21, { align: 'center' });
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(9);
  doc.text('проектно-строительная компания', 102, 27, { align: 'center' });
  doc.setFillColor(135, 210, 40); doc.rect(24, 12, 12, 5, 'F');
  doc.setFillColor(35, 170, 210); doc.rect(29, 18, 12, 5, 'F');
  doc.setFillColor(245, 210, 25); doc.rect(35, 24, 12, 5, 'F');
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
  doc.setFont('Roboto', 'bold'); doc.setFontSize(14); doc.text('Коммерческое предложение', 105, 78, { align: 'center' });
  doc.setFont('Roboto', 'normal'); doc.setFontSize(10);
  doc.text('Направляем вам Коммерческое предложение на выполнение работ:', 15, 87);

  const rows: RowInput[] = data.lines.map((line, index) => [
    { content: String(index + 1), styles: { halign: 'center' } },
    { content: line.address || data.addresses, styles: { halign: 'center' } },
    { content: line.name, styles: { halign: 'center' } },
    { content: line.term, styles: { halign: 'center' } },
    { content: `${line.quantity}/${line.unit}`, styles: { halign: 'center' } },
    { content: fmtMoney(line.quantity * line.price), styles: { halign: 'right' } },
  ]);
  const total = data.lines.reduce((sum, line) => sum + line.quantity * line.price, 0);
  rows.push([
    { content: '', styles: { fillColor: [220, 220, 220] } },
    { content: `ВСЕГО, за ${data.section.toLowerCase()} за 1 объект`, colSpan: 4, styles: { fillColor: [220, 220, 220], fontStyle: 'bold', halign: 'right' } },
    { content: fmtMoney(total), styles: { fillColor: [220, 220, 220], fontStyle: 'bold', halign: 'right' } },
  ]);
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
  const y = (doc as any).lastAutoTable.finalY + 5;
  doc.setFontSize(10);
  doc.text(`Срок действия коммерческого предложения: ${data.validityMonths} месяца.`, 15, y);
  doc.text('ООО «ПСК СИСТЕМА» применяет УСН и не является плательщиком НДС на основании пункта 2 статьи 346.11 НК РФ', 15, y + 6, { maxWidth: 180 });
  doc.text('Генеральный директор', 15, y + 28);
  doc.text('Дробчук', 160, y + 28); doc.text('Евгений Викторович', 160, y + 34);
  doc.setDrawColor(80, 110, 180); doc.setLineWidth(0.8); doc.circle(105, y + 31, 14); doc.setFontSize(6); doc.text('ПСК СИСТЕМА', 105, y + 32, { align: 'center' });
  return doc.output('blob');
}

