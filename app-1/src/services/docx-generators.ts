import {
  AlignmentType, Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow,
  TextRun, WidthType,
} from 'docx';
import type { Project } from '@/types/project';
import type { ContractData, ContractSection } from './contract-pdf-generator';

function textParagraph(text: string, bold = false) {
  return new Paragraph({
    children: [new TextRun({ text, bold, font: 'Arial', size: 20 })],
    spacing: { after: 100 },
  });
}

export async function generateContractDocx(data: ContractData, sections: ContractSection[]): Promise<Blob> {
  const children: Paragraph[] = [
    new Paragraph({ text: `ДОГОВОР № ${data.number || '—'}`, heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER }),
    new Paragraph({ text: `${data.city || 'Москва'} · ${data.date}`, alignment: AlignmentType.RIGHT }),
    textParagraph(`Заказчик: ${data.customer.name || '—'}`),
    textParagraph(`Объект: ${data.object_name || '—'}${data.object_address ? `, ${data.object_address}` : ''}`),
  ];
  (data.objects || []).slice(1).forEach((object) => children.push(textParagraph(`Объект ${object.number}: ${object.name || '—'}${object.address ? `, ${object.address}` : ''}`)));
  sections.forEach((section) => {
    children.push(new Paragraph({ text: section.title, heading: HeadingLevel.HEADING_1 }));
    section.body.split('\n').forEach((line) => children.push(textParagraph(line)));
  });
  if (data.tz_text.trim()) {
    children.push(new Paragraph({ text: 'Приложение № 2 — Техническое задание', heading: HeadingLevel.HEADING_1 }));
    data.tz_text.split('\n').forEach((line) => children.push(textParagraph(line)));
  }
  children.push(new Paragraph({ text: 'Приложение № 1 — Сметный расчёт', heading: HeadingLevel.HEADING_1 }));
  const rows = [
    new TableRow({ children: ['Наименование', 'Ед.', 'Кол-во', 'Цена', 'Сумма'].map((v) => new TableCell({ children: [textParagraph(v, true)] })) }),
    ...data.estimate.map((line) => new TableRow({ children: [line.name, line.unit, String(line.qty), String(line.price), String(line.qty * line.price)].map((v) => new TableCell({ children: [textParagraph(v)] })) })),
  ];
  const table = new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } });
  const doc = new Document({ sections: [{ properties: {}, children: [...children, table] }] });
  return Packer.toBlob(doc);
}

export async function generateCPDocx(
  project: Project,
  oneTimeItems: Array<{ item: { name: string; unit: string }; qty: number; total: number; siteId: string }>,
  monthlyItems: Array<{ item: { name: string; unit: string }; qty: number; total: number; siteId: string }>,
  finalOneTime: number,
  finalMonthly: number,
  siteLabel?: string,
): Promise<Blob> {
  const sites = project.sites?.length ? project.sites : [{ id: 'legacy', address: project.address || 'Адрес не указан' }];
  const addressFor = (id: string) => siteLabel || (id === '__common__' ? 'Все адреса проекта' : sites.find((s) => s.id === id)?.address || 'Адрес не указан');
  const rows = [...oneTimeItems, ...monthlyItems].map((entry) => [addressFor(entry.siteId), entry.item.name, entry.item.unit, String(entry.qty), String(entry.total)]);
  const table = new Table({
    rows: [
      new TableRow({ children: ['Адрес', 'Услуга', 'Ед.', 'Кол-во', 'Сумма'].map((v) => new TableCell({ children: [textParagraph(v, true)] })) }),
      ...rows.map((row) => new TableRow({ children: row.map((v) => new TableCell({ children: [textParagraph(v)] })) })),
    ], width: { size: 100, type: WidthType.PERCENTAGE },
  });
  const doc = new Document({ sections: [{ properties: {}, children: [
    new Paragraph({ text: `КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ № ${project.request_number || '—'}`, heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER }),
    textParagraph(`Заказчик: ${project.sales.questionnaire_data?.full_name || project.client_name || '—'}`),
    textParagraph(`Итого единоразово: ${finalOneTime}`),
    textParagraph(`Итого ежемесячно: ${finalMonthly}`), table,
  ] }] });
  return Packer.toBlob(doc);
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
