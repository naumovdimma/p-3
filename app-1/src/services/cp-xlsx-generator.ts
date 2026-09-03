import * as XLSX from 'xlsx';
import type { Project } from '@/types/project';
import type { PdfCompany } from './legal-entities';

interface CPItem {
  item: { name: string; unit: string };
  qty: number;
  total: number;
  siteId: string;
}

const INTRO = 'Компания готова выполнить работы по организации сопряжения ОСО с региональной системой оповещения (РСО) для своевременного доведения информации и сигналов оповещения в автоматизированном режиме.';
const NOTES = [
  'Коммерческое предложение является ориентировочным и может быть уточнено после обследования объекта.',
  'Срок действия коммерческого предложения — 1 месяц.',
  'Сумма и налоговый режим определяются реквизитами выбранного юридического лица.',
];

const money = (value: number) => Math.round(value);

/** Builds a real XLSX workbook while keeping the reference КП's simple, printable layout. */
export function generateCPXlsx(
  project: Project,
  oneTimeItems: CPItem[],
  monthlyItems: CPItem[],
  finalOneTime: number,
  finalMonthly: number,
  siteLabel?: string,
  company?: PdfCompany,
): Blob {
  const qd = project.sales.questionnaire_data;
  const sites = project.sites?.length
    ? project.sites
    : [{ id: 'legacy', address: qd?.object_address || project.address || 'г. Москва' }];
  const addressFor = (siteId: string) => siteLabel
    || (siteId === '__common__' ? 'Все адреса проекта' : sites.find((site) => site.id === siteId)?.address || 'Адрес не указан');
  const client = qd?.full_name || project.client_name || '';
  const date = new Date().toLocaleDateString('ru-RU');
  const rows: (string | number)[][] = [];
  const blank = () => rows.push([]);
  const companyName = company?.name || 'ООО «Р-3 ГРУП»';

  rows.push([companyName]);
  rows.push([company ? `ОГРН ${company.ogrn}; ИНН ${company.inn}` : '']);
  rows.push([company?.kpp ? `КПП ${company.kpp}` : '']);
  rows.push([company?.addressLines.join(' ') || '']);
  rows.push([company?.email ? `e-mail: ${company.email}` : '']);
  rows.push([`${date}  № ${project.request_number || '—'}`]);
  blank();
  rows.push(['КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ']);
  rows.push([client ? `${INTRO} Заказчик: ${client}.` : INTRO]);
  rows.push(['Стоимость работ включает в себя:']);
  rows.push(['СОПРЯЖЕНИЕ через АПУ РСО (VPN канал основной + резервный)']);
  rows.push(['№пп', 'Адрес предоставления услуг', '', 'Наименование услуг', '', 'Период предоставления', 'Кол-во/ед. изм.', '', 'Сумма']);

  const appendSection = (title: string, items: CPItem[], period: string, total: number) => {
    if (items.length === 0) return;
    rows.push([title]);
    items.forEach((entry, index) => rows.push([
      index + 1,
      addressFor(entry.siteId),
      '',
      entry.item.name,
      '',
      period,
      `${entry.qty}/${entry.item.unit}`,
      '',
      money(entry.total),
    ]));
    rows.push(['', `Итого${period === '1 мес' ? ', ежемесячно' : ' единоразово'} за объект`, '', '', '', '', '', '', money(total)]);
  };

  appendSection('Раздел I. Организация сопряжения', oneTimeItems, project.sales.cp_deadline ? new Date(project.sales.cp_deadline).toLocaleDateString('ru-RU') : '40 р.дн.', finalOneTime);
  appendSection('Раздел II. Ежемесячная абонентская плата и техническое обслуживание', monthlyItems, '1 мес', finalMonthly);
  if (oneTimeItems.length) rows.push(['', 'ВСЕГО, единоразово за АПУ РСО + организация VPN-канала за 1 объект', '', '', '', '', '', '', money(finalOneTime)]);
  if (monthlyItems.length) rows.push(['', 'ВСЕГО, ежемесячно за ТО АПУ + предоставление каналов связи за 1 объект', '', '', '', '', '', '', money(finalMonthly)]);
  blank();
  rows.push(['Примечания:']);
  NOTES.forEach((note, index) => rows.push([`${index + 1}. ${note}`]));
  blank();
  rows.push([`тел. ${company?.phone || ''}`]);
  rows.push([company?.signerTitle || 'Управляющий']);
  rows.push([company?.signerName?.join(' ') || '']);

  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet['!cols'] = [
    { wch: 7 }, { wch: 28 }, { wch: 3 }, { wch: 42 }, { wch: 3 },
    { wch: 20 }, { wch: 17 }, { wch: 3 }, { wch: 17 }, { wch: 3 },
  ];
  sheet['!rows'] = rows.map((row) => ({ hpt: row.length === 1 && String(row[0] || '').length > 100 ? 42 : 20 }));
  sheet['!merges'] = [
    { s: { r: 7, c: 0 }, e: { r: 7, c: 8 } },
    { s: { r: 8, c: 0 }, e: { r: 8, c: 8 } },
    { s: { r: 9, c: 0 }, e: { r: 9, c: 8 } },
    { s: { r: 10, c: 0 }, e: { r: 10, c: 8 } },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'КП');
  const bytes = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  return new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
