import {
  AlignmentType, BorderStyle, Document, Header, ImageRun, PageBreak, Packer, Paragraph,
  ShadingType, Table, TableCell, TableRow, TextRun, WidthType, type IRunOptions, type IParagraphOptions,
} from 'docx';
import type { Project } from '@/types/project';
import type { ContractData, ContractSection } from './contract-pdf-generator';
import { R3_COMPANY, fmtMoney } from './pdf/r3-cp-layout';
import { R3_LOGO_PNG } from './assets/r3-brand';
import { rubInWords } from './rub-in-words';

const FONT = 'Roboto';
const BLACK = '000000';
const GREY = 'D9D9D9';
const borders = { top: { style: BorderStyle.SINGLE, size: 4, color: BLACK }, bottom: { style: BorderStyle.SINGLE, size: 4, color: BLACK }, left: { style: BorderStyle.SINGLE, size: 4, color: BLACK }, right: { style: BorderStyle.SINGLE, size: 4, color: BLACK } };

function imageData(uri: string): Uint8Array { const binary = atob(uri.substring(uri.indexOf(',') + 1)); return Uint8Array.from(binary, (char) => char.charCodeAt(0)); }
function run(text: string, options: IRunOptions = {}) { return new TextRun({ text, font: FONT, size: 19, color: BLACK, ...options }); }
function paragraph(text = '', options: IParagraphOptions = {}) { return new Paragraph({ spacing: { after: 100, line: 276 }, children: [run(text)], ...options }); }
function heading(text: string, size = 22) { return new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 180, after: 160 }, children: [run(text, { bold: true, size })] }); }
function cell(text: string, width: number, options: { bold?: boolean; fill?: string; align?: (typeof AlignmentType)[keyof typeof AlignmentType] } = {}) {
  return new TableCell({ width: { size: width, type: WidthType.DXA }, borders, shading: options.fill ? { type: ShadingType.CLEAR, fill: options.fill } : undefined, verticalAlign: 'center', children: [paragraph(text, { alignment: options.align ?? AlignmentType.LEFT, spacing: { after: 0, line: 240 }, children: [run(text, { bold: options.bold, size: 17 })] })] });
}
function table(headers: string[], rows: string[][], widths: number[]) {
  return new Table({ width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA }, layout: 'fixed', rows: [new TableRow({ children: headers.map((value, index) => cell(value, widths[index], { bold: true, fill: GREY, align: AlignmentType.CENTER })) }), ...rows.map((row) => new TableRow({ children: row.map((value, index) => cell(value, widths[index], { align: index === row.length - 1 ? AlignmentType.RIGHT : AlignmentType.LEFT })) }))] });
}
function brandHeader() { return new Header({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ data: imageData(R3_LOGO_PNG), transformation: { width: 105, height: 72 }, type: 'png' })] })] }); }
function partyBlock(data: ContractData) {
  const customer = data.customer;
  const customerLines = [customer.name, customer.address, `ИНН ${customer.inn}  КПП ${customer.kpp}`, customer.phone, customer.email, `Подписант: ${customer.signer_title} / ${customer.signer_short}`].filter(Boolean);
  const contractorLines = [R3_COMPANY.name, R3_COMPANY.addressLines.join(' '), `ОГРН ${R3_COMPANY.ogrn}  ИНН ${R3_COMPANY.inn}  КПП ${R3_COMPANY.kpp}`, data.bank.account && `Р/с ${data.bank.account}`, data.bank.bank_name, data.bank.corr_account && `К/с ${data.bank.corr_account}`, data.bank.bik && `БИК ${data.bank.bik}`, `тел. ${R3_COMPANY.phone}`, R3_COMPANY.email, `${R3_COMPANY.signerTitle} / ${R3_COMPANY.signerName[0]} ${R3_COMPANY.signerName[1][0]}.${R3_COMPANY.signerName[2][0]}.`].filter(Boolean) as string[];
  return new Table({ width: { size: 9630, type: WidthType.DXA }, layout: 'fixed', rows: [new TableRow({ children: [cell('ЗАКАЗЧИК', 4815, { bold: true, fill: GREY }), cell('ПОДРЯДЧИК', 4815, { bold: true, fill: GREY })] }), new TableRow({ children: [cell(customerLines.join('\n'), 4815), cell(contractorLines.join('\n'), 4815)] })] });
}
function appendixHeader(number: number, data: ContractData, title: string) { return [new Paragraph({ alignment: AlignmentType.RIGHT, children: [run(`Приложение № ${number}\nк Договору № ${data.number || '—'}\nот ${data.date}`, { size: 18 })] }), heading(title, 25)]; }

export async function generateContractDocx(data: ContractData, sections: ContractSection[]): Promise<Blob> {
  const objects = (data.objects ?? []).map((object) => `${object.number}. ${object.name || '—'}${object.address ? ` — ${object.address}` : ''}`);
  const total = data.estimate.reduce((sum, line) => sum + line.qty * line.price, 0);
  const body = [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 160, after: 80 }, children: [run('ДОГОВОР ПОДРЯДА', { bold: true, size: 28 })] }), new Paragraph({ alignment: AlignmentType.CENTER, children: [run(`№ ${data.number || '—'}`, { bold: true, size: 22 })] }), new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { after: 220 }, children: [run(`${data.city || 'Москва'}  ${data.date}`, { size: 19 })] }), paragraph(`Заказчик: ${data.customer.name || '—'}`), paragraph(`Объект${objects.length > 1 ? 'ы' : ''}: ${objects.join('; ') || '—'}`), ...sections.flatMap((section) => [heading(section.title, 21), ...section.body.split('\n').map((line) => paragraph(line))]), heading('ПОДПИСИ СТОРОН', 21), partyBlock(data), new Paragraph({ children: [new PageBreak()] }), ...appendixHeader(1, data, 'ЛОКАЛЬНЫЙ СМЕТНЫЙ РАСЧЁТ'), table(['№', 'Наименование работ', 'Ед. изм.', 'Кол-во', 'Цена, ₽', 'Сумма, ₽'], data.estimate.map((line, index) => [String(index + 1), line.name, line.unit || '—', String(line.qty), fmtMoney(line.price), fmtMoney(line.qty * line.price)]), [600, 3900, 1200, 1000, 1450, 1480]), paragraph(`Итого: ${fmtMoney(total)}`, { alignment: AlignmentType.RIGHT, children: [run(`Итого: ${fmtMoney(total)}`, { bold: true, size: 20 })] }), paragraph(`Всего по смете: ${rubInWords(total)}.`, { children: [run(`Всего по смете: ${rubInWords(total)}.`, { bold: true })] }), new Paragraph({ children: [new PageBreak()] }), ...appendixHeader(2, data, 'ТЕХНИЧЕСКОЕ ЗАДАНИЕ'), paragraph(`Объект: ${objects.join('; ') || '—'}`, { children: [run(`Объект: ${objects.join('; ') || '—'}`, { bold: true })] }), ...(data.tz_text.trim() ? data.tz_text.split('\n').filter(Boolean).map((line) => paragraph(line)) : [paragraph('Состав и объём работ определяются Сметным расчётом (Приложение № 1).')]), heading('ПОДПИСИ СТОРОН', 21), partyBlock(data)];
  const doc = new Document({ sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 900, right: 1134, bottom: 900, left: 1134 } } }, headers: { default: brandHeader() }, children: body }] });
  return Packer.toBlob(doc);
}

export async function generateCPDocx(project: Project, oneTimeItems: Array<{ item: { name: string; unit: string }; qty: number; total: number; siteId: string }>, monthlyItems: Array<{ item: { name: string; unit: string }; qty: number; total: number; siteId: string }>, finalOneTime: number, finalMonthly: number, siteLabel?: string): Promise<Blob> {
  const sites = project.sites?.length ? project.sites : [{ id: 'legacy', address: project.address || 'Адрес не указан' }];
  const addressFor = (id: string) => siteLabel || (id === '__common__' ? 'Все адреса проекта' : sites.find((site) => site.id === id)?.address || 'Адрес не указан');
  const client = project.sales.questionnaire_data?.full_name || project.client_name || '—';
  const rows = [...oneTimeItems, ...monthlyItems].map((entry, index) => [String(index + 1), addressFor(entry.siteId), entry.item.name, entry.item.unit, String(entry.qty), fmtMoney(entry.total)]);
  const notes = ['Коммерческое предложение является ориентировочным и может быть уточнено после обследования объекта.', 'Срок действия коммерческого предложения — 1 месяц.', 'Сумма и налоговый режим определяются реквизитами выбранного юридического лица.'];
  const children = [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 900, after: 80 }, children: [run('КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ', { bold: true, size: 27, color: '595959' })] }), paragraph(`№ ${project.request_number || '—'}    Заказчик: ${client}`, { alignment: AlignmentType.CENTER }), paragraph('ООО «Р-3 ГРУП» готово выполнить работы по организации сопряжения ОСО с региональной системой оповещения (РСО) для своевременного доведения информации и сигналов оповещения.'), table(['№пп', 'Адрес предоставления услуг', 'Наименование услуг', 'Ед.', 'Кол-во', 'Сумма'], rows, [600, 2500, 3000, 800, 1000, 1730]), paragraph(`Итого единоразово: ${fmtMoney(finalOneTime)}`, { alignment: AlignmentType.RIGHT, children: [run(`Итого единоразово: ${fmtMoney(finalOneTime)}`, { bold: true })] }), paragraph(`Итого ежемесячно: ${fmtMoney(finalMonthly)}`, { alignment: AlignmentType.RIGHT, children: [run(`Итого ежемесячно: ${fmtMoney(finalMonthly)}`, { bold: true })] }), heading('Примечания', 20), ...notes.map((note, index) => paragraph(`${index + 1}. ${note}`))];
  const doc = new Document({ sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 900, right: 1134, bottom: 900, left: 1134 } } }, headers: { default: brandHeader() }, children }] });
  return Packer.toBlob(doc);
}

export function downloadBlob(blob: Blob, fileName: string) { const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = fileName; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
