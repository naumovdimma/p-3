import jsPDF from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import { R3_LOGO_PNG, R3_SEAL_JPG } from './assets/r3-brand';
import { R3_COMPANY, R3_MARGIN, R3_GREY_FILL, fmtMoney, registerR3Fonts } from './pdf/r3-cp-layout';
import { rubInWords, numInWords, plural } from './rub-in-words';
import type { BankDetails } from './invoice-pdf-generator';

/** Реквизиты стороны договора (Заказчик). Набор полей — как у Р-3. */
export interface ContractParty {
  name: string;
  inn: string;
  kpp: string;
  ogrn: string;
  address: string;
  phone: string;
  email: string;
  account: string;
  bank_name: string;
  corr_account: string;
  bik: string;
  /** «Генерального директора» — в родительном падеже для преамбулы */
  signer_title_genitive: string;
  /** «Иванова Ивана Ивановича» — в родительном падеже */
  signer_name_genitive: string;
  /** «Генеральный директор» — для блока подписи */
  signer_title: string;
  /** «Иванов И.И.» — для блока подписи */
  signer_short: string;
}

export const EMPTY_CONTRACT_PARTY: ContractParty = {
  name: '', inn: '', kpp: '', ogrn: '', address: '', phone: '', email: '',
  account: '', bank_name: '', corr_account: '', bik: '',
  signer_title_genitive: 'Генерального директора',
  signer_name_genitive: '',
  signer_title: 'Генеральный директор',
  signer_short: '',
};

export interface ContractEstimateLine {
  id: string;
  name: string;
  unit: string;
  qty: number;
  price: number;
}

/** Редактируемый пункт договора. */
export interface ContractSection {
  id: string;
  title: string;
  /** Абзацы одним текстом, разделитель — перевод строки */
  body: string;
}

export interface ContractObject {
  /** Порядковый номер объекта в проекте. */
  number: string;
  name: string;
  address: string;
}

export interface ContractData {
  number: string;
  /** ISO-дата договора */
  date: string;
  city: string;
  customer: ContractParty;
  /** Банковские реквизиты Подрядчика (Р-3) — те же, что в счёте */
  bank: BankDetails;
  object_name: string;
  object_address: string;
  /** Структурированный список объектов; legacy fields выше остаются для старых шаблонов. */
  objects?: ContractObject[];
  vat_percent: number;
  /** Аванс в процентах от стоимости работ (100 — полная предоплата) */
  advance_percent: number;
  advance_days: number;
  work_days: number;
  warranty_months: number;
  penalty_percent: number;
  responsible_contractor: string;
  responsible_customer: string;
  sections: ContractSection[];
  estimate: ContractEstimateLine[];
  /** Приложение № 2 — техническое задание, абзацы через перевод строки */
  tz_text: string;
  copies: number;
}

/** Юридически читаемый список адресов для предмета договора. */
export function formatContractAddresses(value: string): string {
  const addresses = value.split(/\s*;\s*|\s*\n\s*/).map((address) => address.trim()).filter(Boolean);
  return addresses.join('; ');
}

export function formatContractObjects(objects: ContractObject[] | undefined): string {
  return (objects ?? []).map((object) => {
    const name = object.name.trim();
    const address = object.address.trim();
    const number = object.number.trim();
    const label = [number && `объект № ${number}`, name && `«${name}»`].filter(Boolean).join(' ');
    return [label, address && `расположенный по адресу: ${address}`].filter(Boolean).join(', ');
  }).filter(Boolean).join('; ');
}

export function contractObjectPhrase(data: Pick<ContractData, 'object_name' | 'object_address' | 'objects'>): string {
  const structured = formatContractObjects(data.objects);
  if (structured) return structured;
  const name = data.object_name.trim();
  const addresses = formatContractAddresses(data.object_address);
  const addressPhrase = addresses ? `расположенном${name ? '' : 'ых'} по адрес${addresses.includes(';') ? 'ам' : 'у'}: ${addresses}` : '';
  return [name, addressPhrase].filter(Boolean).join(', ');
}

export function contractTotals(data: ContractData) {
  const total = data.estimate.reduce((s, l) => s + l.qty * l.price, 0);
  const vat = data.vat_percent > 0 ? (total * data.vat_percent) / (100 + data.vat_percent) : 0;
  const advance = (total * data.advance_percent) / 100;
  return { total, vat, advance };
}

function formatDate(iso: string): string {
  const d = iso ? new Date(iso) : new Date();
  return Number.isNaN(d.getTime()) ? new Date().toLocaleDateString('ru-RU') : d.toLocaleDateString('ru-RU');
}

function moneyWithWords(sum: number): string {
  return `${fmtMoney(sum)} (${rubInWords(sum)})`;
}

function daysPhrase(n: number, kind: 'рабочих' | 'календарных' | 'банковских' = 'рабочих'): string {
  return `${n} (${numInWords(n)}) ${kind} ${plural(n, ['день', 'дня', 'дней'])}`;
}

/**
 * Типовой текст договора подряда Р-3 ГРУП с подставленными значениями.
 * Пользователь может править любой пункт перед генерацией PDF.
 */
export function buildContractSections(data: ContractData): ContractSection[] {
  const { total, vat, advance } = contractTotals(data);
  const vatPhrase = data.vat_percent > 0
    ? `, в т.ч. НДС ${data.vat_percent}% — ${moneyWithWords(vat)}`
    : ', НДС не облагается';
  const objectPhrase = contractObjectPhrase(data);

  return [
    {
      id: 'subject',
      title: 'ПРЕДМЕТ ДОГОВОРА',
      body: [
        `1.1. Подрядчик обязуется выполнить комплекс работ на объекте: ${objectPhrase || '—'}.`,
        '1.2. Объём и стоимость работ, подлежащих выполнению, определяются Сметным расчётом (Приложение № 1) и Техническим заданием (Приложение № 2), согласованными Сторонами и являющимися неотъемлемой частью настоящего Договора. В случае возникновения необходимости проведения дополнительных работ на объекте Стороны заключают дополнительные соглашения к настоящему Договору.',
        '1.3. Заказчик обязуется оплатить Работы согласно условиям настоящего Договора.',
      ].join('\n'),
    },
    {
      id: 'price',
      title: 'СТОИМОСТЬ РАБОТ И ПОРЯДОК РАСЧЁТОВ',
      body: [
        `2.1. Стоимость Работ по настоящему Договору составляет ${moneyWithWords(total)}${vatPhrase}.`,
        'В стоимость Работ входят материалы и оборудование, их доставка и разгрузка на объекте, пусконаладочные работы и все прочие иные затраты Подрядчика, связанные с выполнением Работ.',
        '2.2. Оплата по Договору осуществляется в рублях Российской Федерации.',
        '2.3. Цена Договора включает в себя все затраты, издержки и иные расходы Подрядчика, связанные с исполнением настоящего Договора.',
        '2.4. Цена Договора является твёрдой, определена на весь срок исполнения Договора и не может изменяться в ходе его исполнения.',
        '2.5. Оплата по Договору осуществляется Заказчиком в следующем порядке:',
        `2.5.1. Заказчик в течение ${daysPhrase(data.advance_days)} со дня подписания обеими Сторонами настоящего Договора на основании выставленного Подрядчиком счёта производит предоплату (аванс) в размере ${data.advance_percent}% от стоимости Работ, что составляет ${moneyWithWords(advance)}.`,
        '2.5.2. Обязательства Заказчика по оплате настоящего Договора считаются исполненными с даты поступления денежных средств на расчётный счёт Подрядчика.',
        '2.6. Все платежи по настоящему Договору производятся по безналичному расчёту с расчётного счёта Заказчика на расчётный счёт Подрядчика.',
      ].join('\n'),
    },
    {
      id: 'terms',
      title: 'СРОКИ ВЫПОЛНЕНИЯ РАБОТ',
      body: [
        `3.1. Срок выполнения Работ по Договору составляет ${daysPhrase(data.work_days)} с даты зачисления предоплаты согласно п. 2.5.1 настоящего Договора на расчётный счёт Подрядчика.`,
        'Подрядчик приступает к выполнению Работ при условии предоставления Заказчиком допуска на объект специалистов Подрядчика и готовности объекта к производству Работ. В случае невыполнения Заказчиком указанных условий Подрядчик вправе не приступать к выполнению Работ, при этом срок начала и окончания Работ переносится пропорционально времени, в течение которого Заказчик не выполнил данные условия.',
        '3.2. Подрядчик вправе с письменного уведомления Заказчика выполнить и сдать Работы досрочно.',
        '3.3. При увеличении сроков по причинам, не зависящим от Подрядчика, срок выполнения Работ продлевается. Изменение срока выполнения Работ оформляется дополнительным соглашением к настоящему Договору.',
      ].join('\n'),
    },
    {
      id: 'duties',
      title: 'ПРАВА И ОБЯЗАННОСТИ СТОРОН',
      body: [
        '4.1. Обязанности Подрядчика:',
        '4.1.1. Своевременно и качественно выполнить Работы, являющиеся предметом настоящего Договора.',
        '4.1.2. Соблюдать законодательство и правила по пожарной и промышленной безопасности, технике безопасности, охране труда и нести всю полноту ответственности в случае их нарушения.',
        `4.1.3. В срок не более ${daysPhrase(2)} с даты подписания настоящего Договора назначить из числа своих сотрудников лиц, отвечающих за рабочее взаимодействие Сторон, и проинформировать об этом Заказчика.`,
        '4.2. Обязанности Заказчика:',
        '4.2.1. Своевременно осуществить оплату за Работы, выполняемые Подрядчиком согласно настоящему Договору.',
        `4.2.2. В срок не более ${daysPhrase(2, 'банковских')} с даты подписания настоящего Договора назначить из числа своих сотрудников лиц, отвечающих за рабочее взаимодействие Сторон, и проинформировать об этом Подрядчика.`,
        '4.2.3. Содействовать выполнению Подрядчиком обязательств по настоящему Договору, обеспечивать доступ сотрудников Подрядчика на объект для выполнения Работ в согласованное время.',
      ].join('\n'),
    },
    {
      id: 'handover',
      title: 'СДАЧА И ПРИЁМКА РАБОТ',
      body: [
        '5.1. По завершении Работ Подрядчик направляет Заказчику универсальный передаточный документ (УПД) и комплект исполнительной документации.',
        `5.2. Заказчик в течение ${daysPhrase(5)} с даты получения УПД подписывает его либо направляет Подрядчику в письменном виде мотивированный отказ от подписания. В случае неподписания Заказчиком в установленный срок УПД и отсутствия мотивированного отказа Работы считаются выполненными в полном объёме и надлежащего качества, принятыми Заказчиком без возражений.`,
        '5.3. В случае мотивированного отказа Заказчика от подписания УПД Стороны подписывают Акт об устранении недостатков. Подрядчик устраняет недостатки за собственный счёт в срок, указанный в Акте. После устранения недостатков Стороны вновь осуществляют процедуру сдачи-приёмки выполненных Работ.',
      ].join('\n'),
    },
    {
      id: 'liability',
      title: 'ОТВЕТСТВЕННОСТЬ СТОРОН',
      body: [
        '6.1. За неисполнение или ненадлежащее исполнение своих обязательств по настоящему Договору Стороны несут ответственность в соответствии с действующим законодательством РФ.',
        '6.2. Стороны освобождаются от ответственности за полное или частичное неисполнение любой из своих обязанностей, если неисполнение будет являться следствием наступления обстоятельств непреодолимой силы, возникших после заключения настоящего Договора.',
        '6.3. Обстоятельствами непреодолимой силы, в частности, считаются стихийные и общественные явления (военные действия, эпидемии, природные катаклизмы и т.п. согласно действующему законодательству РФ), носящие непредотвратимый и чрезвычайный характер и непосредственно препятствующие исполнению обязательств по настоящему Договору.',
        `6.4. Сторона, пострадавшая от действия обстоятельств непреодолимой силы, должна уведомить другую Сторону о типе и возможной продолжительности таких обстоятельств в течение ${daysPhrase(10, 'календарных')} со дня их возникновения. Факты, изложенные в уведомлении, должны быть подтверждены компетентным органом или организацией.`,
        '6.5. Исполнение обязательств по настоящему Договору в случае возникновения обстоятельств непреодолимой силы отодвигается на срок действия таких обстоятельств.',
        '6.6. Если невозможность полного или частичного исполнения обязательств одной из Сторон будет существовать свыше 3 (трёх) месяцев, любая Сторона вправе расторгнуть настоящий Договор в одностороннем внесудебном порядке, в письменной форме известив об этом другую Сторону и произведя взаиморасчёты.',
        `6.7. При нарушении сроков выполнения Работ, предусмотренных настоящим Договором, Заказчик имеет право потребовать уплаты неустойки в размере ${data.penalty_percent}% от стоимости настоящего Договора за каждый календарный день просрочки.`,
        `6.8. Ответственные исполнители по Договору: от Подрядчика — ${data.responsible_contractor || '—'}; от Заказчика — ${data.responsible_customer || '—'}.`,
      ].join('\n'),
    },
    {
      id: 'other',
      title: 'ПРОЧИЕ УСЛОВИЯ',
      body: [
        '7.1. Настоящий Договор может быть изменён, дополнен, продлён, расторгнут по соглашению Сторон.',
        '7.2. Все дополнения и изменения к настоящему Договору имеют юридическую силу только в том случае, если они составлены в письменной форме и подписаны надлежащим образом уполномоченными представителями Сторон.',
        '7.3. Приложения к настоящему Договору являются его неотъемлемой частью.',
        `7.4. Споры и разногласия по настоящему Договору разрешаются путём переговоров Сторон, а также направления претензий. Срок рассмотрения претензии — ${daysPhrase(10)} с момента её получения. В случае неурегулирования разногласий в досудебном порядке Стороны передают их на рассмотрение в Арбитражный суд города Москвы.`,
        '7.5. Во всех остальных случаях, прямо не предусмотренных настоящим Договором, Стороны руководствуются действующим законодательством РФ.',
        '7.6. Стороны подтверждают взаимное согласие на обмен юридически значимыми документами (договорами, товарными накладными, счетами на оплату, УПД и др.) в электронном виде по телекоммуникационным каналам связи через систему электронного документооборота СБИС/Диадок.',
        `7.7. Настоящий Договор составлен в ${data.copies} (${numInWords(data.copies)}) ${plural(data.copies, ['экземпляре', 'экземплярах', 'экземплярах'])}, имеющих одинаковую юридическую силу, по одному экземпляру для каждой из Сторон.`,
        '7.8. После подписания настоящего Договора все предыдущие переговоры и корреспонденция в отношении его предмета теряют юридическую силу.',
        `7.10. При изменении местонахождения, наименования, банковских реквизитов или реорганизации любой из Сторон она обязана сообщить об этом другой Стороне в течение ${daysPhrase(5, 'банковских')}.`,
        '7.11. Стороны гарантируют, что зарегистрированы в установленном порядке, состоят на учёте в налоговом органе, своевременно исполняют обязанности налогоплательщика, не находятся в стадии банкротства, ликвидации или реорганизации и располагают ресурсами, необходимыми для исполнения обязательств по настоящему Договору.',
        '7.12. Подрядчик вправе привлекать для выполнения Работ третьих лиц, оставаясь ответственным за их действия перед Заказчиком.',
      ].join('\n'),
    },
    {
      id: 'validity',
      title: 'СРОК ДЕЙСТВИЯ И УСЛОВИЯ РАСТОРЖЕНИЯ ДОГОВОРА',
      body: '8.1. Настоящий Договор вступает в силу с момента подписания его Сторонами и действует до полного выполнения Сторонами своих обязательств.',
    },
    {
      id: 'warranty',
      title: 'ГАРАНТИИ ПОДРЯДЧИКА',
      body: [
        `9.1. Срок гарантии на выполненные Работы и оборудование — ${data.warranty_months} (${numInWords(data.warranty_months)}) ${plural(data.warranty_months, ['месяц', 'месяца', 'месяцев'])} с даты подписания Сторонами УПД.`,
        '9.2. Подрядчик гарантирует надлежащее качество Работ, выполнение их в полном объёме в соответствии с действующими нормативно-техническими документами и законодательством РФ.',
        '9.3. Подрядчик гарантирует неразглашение третьим лицам информации, ставшей известной при исполнении своих обязательств.',
        '9.4. Подрядчик гарантирует своевременное устранение недостатков, выявленных в ходе Работ, при приёмке Работ и в течение гарантийного срока.',
      ].join('\n'),
    },
    {
      id: 'appendices',
      title: 'ПРИЛОЖЕНИЯ К НАСТОЯЩЕМУ ДОГОВОРУ',
      body: ['10.1. Приложение № 1 — Сметный расчёт.', '10.2. Приложение № 2 — Техническое задание.'].join('\n'),
    },
  ];
}

export function makeContractFileName(data: ContractData): string {
  const safe = (data.number || 'без-номера').replace(/[\\/:*?"<>|]+/g, '_');
  return `Договор_№_${safe}_от_${formatDate(data.date)}.pdf`;
}

/** Договор подряда на фирменном бланке ООО «Р-3 ГРУП» + Приложения № 1 и № 2. */
export function generateContractPdf(data: ContractData): Blob {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  registerR3Fonts(doc);

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const contentW = pageW - R3_MARGIN * 2;
  let y = 16;

  const ensure = (needed: number) => {
    if (y + needed > pageH - 16) {
      doc.addPage();
      y = 20;
    }
  };

  const paragraph = (text: string, opts?: { bold?: boolean; size?: number; gap?: number }) => {
    doc.setFont('Roboto', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(opts?.size ?? 9.5);
    doc.setTextColor(0, 0, 0);
    const lines = doc.splitTextToSize(text, contentW);
    const lh = (opts?.size ?? 9.5) * 0.47;
    ensure(lines.length * lh + 2);
    doc.text(lines, R3_MARGIN, y, { align: 'justify', maxWidth: contentW });
    y += lines.length * lh + (opts?.gap ?? 2);
  };

  // ── Шапка ──
  doc.addImage(R3_LOGO_PNG, 'PNG', R3_MARGIN, y, 26, 17.9);
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(0, 0, 0);
  doc.text(`ДОГОВОР № ${data.number || '—'}`, pageW - R3_MARGIN, y + 8, { align: 'right' });
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(9.5);
  doc.text(`${data.city || 'Москва'}, ${formatDate(data.date)} г.`, pageW - R3_MARGIN, y + 14.5, { align: 'right' });
  y += 24;

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.4);
  doc.line(R3_MARGIN, y, pageW - R3_MARGIN, y);
  y += 6;

  // ── Преамбула ──
  const c = data.customer;
  paragraph(
    `${c.name || '—'}, именуемое в дальнейшем «Заказчик», в лице ${c.signer_title_genitive || 'руководителя'} ${c.signer_name_genitive || '—'}, действующего на основании Устава, с одной стороны, и ${R3_COMPANY.name}, именуемое в дальнейшем «Подрядчик», в лице Управляющего ИП Харитоновой Елизаветы Равильевны, действующего на основании Устава, с другой стороны, именуемые в дальнейшем совместно «Стороны», а по отдельности «Сторона», заключили настоящий Договор о нижеследующем:`,
    { gap: 5 },
  );

  // ── Разделы ──
  data.sections.forEach((section, index) => {
    ensure(12);
    doc.setFont('Roboto', 'bold');
    doc.setFontSize(10);
    doc.text(`${index + 1}. ${section.title}`, R3_MARGIN, y);
    y += 5.5;
    section.body
      .split('\n')
      .map((p) => p.trim())
      .filter(Boolean)
      .forEach((p) => paragraph(p));
    y += 3;
  });

  // ── Реквизиты сторон ──
  ensure(20);
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(10);
  doc.text(`${data.sections.length + 1}. ЮРИДИЧЕСКИЕ АДРЕСА И РЕКВИЗИТЫ СТОРОН`, R3_MARGIN, y);
  y += 4;

  const customerBlock = [
    c.name,
    c.address,
    c.ogrn ? `ОГРН ${c.ogrn}` : '',
    c.inn ? `ИНН ${c.inn}` : '',
    c.kpp ? `КПП ${c.kpp}` : '',
    c.account ? `Р/с ${c.account}` : '',
    c.bank_name,
    c.corr_account ? `К/с ${c.corr_account}` : '',
    c.bik ? `БИК ${c.bik}` : '',
    c.phone ? `Тел. ${c.phone}` : '',
    c.email ? `e-mail: ${c.email}` : '',
    '',
    c.signer_title,
    '',
    `_________________ / ${c.signer_short || '________________'} /`,
    'М.П.',
  ]
    .map((l) => (l === '' ? ' ' : l))
    .filter((l) => l.length > 0)
    .join('\n');

  const contractorBlock = [
    R3_COMPANY.name,
    R3_COMPANY.addressLines.join(' '),
    `ОГРН ${R3_COMPANY.ogrn}`,
    `ИНН ${R3_COMPANY.inn}`,
    `КПП ${R3_COMPANY.kpp}`,
    data.bank.account ? `Р/с ${data.bank.account}` : '',
    data.bank.bank_name,
    data.bank.corr_account ? `К/с ${data.bank.corr_account}` : '',
    data.bank.bik ? `БИК ${data.bank.bik}` : '',
    `Тел. ${R3_COMPANY.phone}`,
    `e-mail: ${R3_COMPANY.email}`,
    ' ',
    R3_COMPANY.signerTitle,
    ' ',
    `_________________ / ${R3_COMPANY.signerName[0]} ${R3_COMPANY.signerName[1][0]}.${R3_COMPANY.signerName[2][0]}. /`,
    'М.П.',
  ]
    .filter((l) => l.length > 0)
    .join('\n');

  autoTable(doc, {
    startY: y,
    margin: { left: R3_MARGIN, right: R3_MARGIN },
    head: [['Заказчик:', 'Подрядчик:']],
    body: [[customerBlock, contractorBlock]],
    theme: 'grid',
    styles: { font: 'Roboto', fontSize: 8.5, cellPadding: 2.4, lineColor: [0, 0, 0], lineWidth: 0.15, textColor: [0, 0, 0], valign: 'top' },
    headStyles: { font: 'Roboto', fontStyle: 'bold', fillColor: R3_GREY_FILL, textColor: [0, 0, 0], fontSize: 9 },
    columnStyles: { 0: { cellWidth: contentW / 2 }, 1: { cellWidth: contentW / 2 } },
  });
  // @ts-expect-error jspdf-autotable расширяет doc во время выполнения
  y = (doc.lastAutoTable?.finalY ?? y) + 8;

  // ── Приложение № 1 — Сметный расчёт ──
  const { total, vat } = contractTotals(data);
  doc.addPage();
  y = 20;
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(9.5);
  doc.text(['Приложение № 1', `к Договору № ${data.number || '—'}`, `от ${formatDate(data.date)}`], pageW - R3_MARGIN, y, { align: 'right' });
  y += 18;
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(13);
  doc.text('ЛОКАЛЬНЫЙ СМЕТНЫЙ РАСЧЁТ', pageW / 2, y, { align: 'center' });
  y += 9;

  const body: RowInput[] = data.estimate.map((l, i) => [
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
    head: [['№', 'Наименование работ', 'Ед. изм.', 'Кол-во', 'Цена, ₽', 'Сумма, ₽']],
    body,
    theme: 'grid',
    styles: { font: 'Roboto', fontSize: 8.5, cellPadding: 1.8, lineColor: [0, 0, 0], lineWidth: 0.15, textColor: [0, 0, 0], valign: 'middle' },
    headStyles: { font: 'Roboto', fontStyle: 'bold', fillColor: R3_GREY_FILL, textColor: [0, 0, 0], halign: 'center', fontSize: 8.5 },
    columnStyles: { 0: { cellWidth: 9 }, 2: { cellWidth: 18 }, 3: { cellWidth: 16 }, 4: { cellWidth: 26 }, 5: { cellWidth: 28 } },
  });
  // @ts-expect-error jspdf-autotable расширяет doc во время выполнения
  y = (doc.lastAutoTable?.finalY ?? y) + 6;

  ensure(24);
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(10);
  doc.text('Итого:', pageW - R3_MARGIN - 34, y, { align: 'right' });
  doc.text(fmtMoney(total), pageW - R3_MARGIN, y, { align: 'right' });
  y += 5.5;
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(9);
  doc.text(data.vat_percent > 0 ? `в т.ч. НДС ${data.vat_percent}%:` : 'НДС не облагается:', pageW - R3_MARGIN - 34, y, { align: 'right' });
  doc.text(fmtMoney(vat), pageW - R3_MARGIN, y, { align: 'right' });
  y += 8;
  paragraph(`Всего по смете: ${rubInWords(total)}.`, { bold: true, size: 9.5, gap: 8 });

  signatureRow(doc, y, data);

  // ── Приложение № 2 — Техническое задание ──
  doc.addPage();
  y = 20;
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(9.5);
  doc.text(['Приложение № 2', `к Договору № ${data.number || '—'}`, `от ${formatDate(data.date)}`], pageW - R3_MARGIN, y, { align: 'right' });
  y += 18;
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(13);
  doc.text('ТЕХНИЧЕСКОЕ ЗАДАНИЕ', pageW / 2, y, { align: 'center' });
  y += 9;

  paragraph(`Объект: ${contractObjectPhrase(data) || '—'}`, { bold: true, gap: 4 });
  const tz = data.tz_text.split('\n').map((p) => p.trim()).filter(Boolean);
  (tz.length ? tz : ['Состав и объём работ определяются Сметным расчётом (Приложение № 1).']).forEach((p) => paragraph(p));
  y += 6;
  signatureRow(doc, y, data);

  return doc.output('blob');
}

/** Подписи Сторон с печатью Подрядчика — для приложений. */
function signatureRow(doc: jsPDF, startY: number, data: ContractData): void {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  let y = startY;
  if (y + 48 > pageH - 14) {
    doc.addPage();
    y = 20;
  }
  const sealW = 38;
  doc.addImage(R3_SEAL_JPG, 'JPEG', pageW / 2 - sealW / 2, y + 2, sealW, sealW * 0.895);

  doc.setFont('Roboto', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  doc.text('Заказчик:', R3_MARGIN, y);
  doc.text('Подрядчик:', pageW - R3_MARGIN, y, { align: 'right' });
  doc.setFont('Roboto', 'normal');
  doc.text(`_____________ / ${data.customer.signer_short || '____________'} /`, R3_MARGIN, y + 14);
  doc.text(
    `_____________ / ${R3_COMPANY.signerName[0]} ${R3_COMPANY.signerName[1][0]}.${R3_COMPANY.signerName[2][0]}. /`,
    pageW - R3_MARGIN,
    y + 14,
    { align: 'right' },
  );
}
