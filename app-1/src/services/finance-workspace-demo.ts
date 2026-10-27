import type {
  DemoContract,
  DemoDocument,
  DemoFinanceProject,
  DemoPayment,
  PlanningEvent,
} from '@/types/finance-workspace';

/** Synthetic examples only. Never sent to the CRM backend or 1C. */
export const demoPayments: DemoPayment[] = [
  {
    id: 'PAY-DEMO-001', date: '2026-10-21', type: 'income', counterparty: 'ООО «Альфа-Строй»',
    projectName: 'БЦ «Полярная 42»', contractNo: 'ТО-2026/014', purpose: 'Ежемесячное обслуживание за октябрь',
    amount: 185000, status: 'overdue', source: 'Демо', documents: ['Счёт № 1042'],
    history: [{ date: '2026-10-05', text: 'Ожидалось поступление по графику' }, { date: '2026-10-20', text: 'Срок оплаты прошёл — демонстрационная просрочка' }],
  },
  {
    id: 'PAY-DEMO-002', date: '2026-10-23', type: 'income', counterparty: 'АО «Финком»',
    projectName: 'Офис «Центр»', contractNo: 'ПР-2026/031', purpose: 'Оплата этапа после монтажа',
    amount: 420000, status: 'expected', source: 'Демо', documents: ['Счёт № 1051'],
    history: [{ date: '2026-10-12', text: 'Платёж добавлен в демонстрационный график' }],
  },
  {
    id: 'PAY-DEMO-003', date: '2026-10-24', type: 'expense', counterparty: 'ТД «Рубеж»',
    projectName: 'Склад «Южный»', contractNo: 'ПР-2026/027', purpose: 'Закупка оборудования для монтажа',
    amount: 315000, status: 'scheduled', source: 'Демо', documents: ['Счёт поставщика № 208'],
    history: [{ date: '2026-10-16', text: 'Плановая выплата добавлена в пример' }],
  },
  {
    id: 'PAY-DEMO-004', date: '2026-10-17', actualDate: '2026-10-17', type: 'income', counterparty: 'ООО «ЛогистикПро»',
    projectName: 'ТЦ «Савёловский»', contractNo: 'ТО-2026/009', purpose: 'Абонентская плата за октябрь',
    amount: 142000, status: 'paid', source: 'Демо', documents: ['УПД № 081', 'Платёжное поручение № 551'],
    history: [{ date: '2026-10-01', text: 'Платёж ожидался' }, { date: '2026-10-17', text: 'Оплачен в демонстрационном сценарии' }],
  },
  {
    id: 'PAY-DEMO-005', date: '2026-10-28', type: 'expense', counterparty: 'ООО «КабельОпт»',
    projectName: 'ТЦ «Савёловский»', contractNo: 'ПР-2026/019', purpose: 'Кабель и монтажные материалы',
    amount: 96000, status: 'scheduled', source: 'Демо', documents: ['Счёт поставщика № 219'],
    history: [{ date: '2026-10-18', text: 'Платёж запланирован (пример)' }],
  },
  {
    id: 'PAY-DEMO-006', date: '2026-11-02', type: 'income', counterparty: 'ООО «Городские системы»',
    projectName: 'ЖК «Марс»', contractNo: 'ТО-2026/021', purpose: 'Ежемесячное обслуживание за ноябрь',
    amount: 210000, status: 'expected', source: 'Демо', documents: [],
    history: [{ date: '2026-10-19', text: 'Добавлено в прогноз (демо)' }],
  },
  {
    id: 'PAY-DEMO-007', date: '2026-10-30', type: 'expense', counterparty: 'ФНС России',
    projectName: 'Общие расходы', contractNo: 'Налоговый календарь', purpose: 'Налоговый платёж (пример)',
    amount: 280000, status: 'scheduled', source: 'Демо', documents: [],
    history: [{ date: '2026-10-10', text: 'Добавлен расчётный налоговый платёж' }],
  },
];

export const demoContracts: DemoContract[] = [
  {
    id: 'CON-DEMO-014', number: 'ТО-2026/014', counterparty: 'ООО «Альфа-Строй»', service: 'Техническое обслуживание',
    startDate: '2026-01-01', endDate: '2026-12-31', monthlyAmount: 185000, calculationMonth: '2026-10', status: 'ready',
    projectName: 'БЦ «Полярная 42»', documentSummary: 'Реализация, УПД, счёт',
    cycles: [
      { month: 'Июль', realization: 'Сформирована', upd: 'Подписан', invoice: 'Выставлен', payment: 'Оплачен' },
      { month: 'Август', realization: 'Сформирована', upd: 'Подписан', invoice: 'Выставлен', payment: 'Оплачен' },
      { month: 'Сентябрь', realization: 'Сформирована', upd: 'Готов', invoice: 'Выставлен', payment: 'Ожидается' },
      { month: 'Октябрь', realization: 'Не сформирована', upd: '—', invoice: '—', payment: '—' },
    ],
  },
  {
    id: 'CON-DEMO-009', number: 'ТО-2026/009', counterparty: 'ООО «ЛогистикПро»', service: 'ТО и мониторинг',
    startDate: '2026-03-01', endDate: '2027-02-28', monthlyAmount: 142000, calculationMonth: '2026-10', status: 'closed',
    projectName: 'ТЦ «Савёловский»', documentSummary: 'Реализация, УПД, счёт',
    cycles: [
      { month: 'Июль', realization: 'Сформирована', upd: 'Подписан', invoice: 'Выставлен', payment: 'Оплачен' },
      { month: 'Август', realization: 'Сформирована', upd: 'Подписан', invoice: 'Выставлен', payment: 'Оплачен' },
      { month: 'Сентябрь', realization: 'Сформирована', upd: 'Подписан', invoice: 'Выставлен', payment: 'Оплачен' },
      { month: 'Октябрь', realization: 'Сформирована', upd: 'Готов', invoice: 'Выставлен', payment: 'Оплачен' },
    ],
  },
  {
    id: 'CON-DEMO-031', number: 'ТО-2026/031', counterparty: 'АО «Финком»', service: 'Регламентное обслуживание',
    startDate: '2026-01-01', endDate: '2026-12-31', monthlyAmount: 220000, calculationMonth: '2026-10', status: 'error',
    projectName: 'Офис «Центр»', documentSummary: 'Недостаточно реквизитов', warning: 'Не заполнен КПП заказчика.',
    cycles: [
      { month: 'Июль', realization: 'Сформирована', upd: 'Подписан', invoice: 'Выставлен', payment: 'Оплачен' },
      { month: 'Август', realization: 'Сформирована', upd: 'Подписан', invoice: 'Выставлен', payment: 'Оплачен' },
      { month: 'Сентябрь', realization: 'Сформирована', upd: 'Подписан', invoice: 'Выставлен', payment: 'Ожидается' },
      { month: 'Октябрь', realization: 'Ошибка данных', upd: '—', invoice: '—', payment: '—' },
    ],
  },
  {
    id: 'CON-DEMO-021', number: 'ТО-2026/021', counterparty: 'ООО «Городские системы»', service: 'ТО пожарной сигнализации',
    startDate: '2026-05-01', endDate: '2027-04-30', monthlyAmount: 210000, calculationMonth: '2026-10', status: 'waiting',
    projectName: 'ЖК «Марс»', documentSummary: 'Ожидает формирования',
    cycles: [
      { month: 'Июль', realization: 'Сформирована', upd: 'Подписан', invoice: 'Выставлен', payment: 'Оплачен' },
      { month: 'Август', realization: 'Сформирована', upd: 'Подписан', invoice: 'Выставлен', payment: 'Оплачен' },
      { month: 'Сентябрь', realization: 'Сформирована', upd: 'Готов', invoice: 'Выставлен', payment: 'Оплачен' },
      { month: 'Октябрь', realization: 'Не сформирована', upd: '—', invoice: '—', payment: '—' },
    ],
  },
];

export const demoDocuments: DemoDocument[] = [
  { id: 'DOC-DEMO-1042', number: '1042', type: 'Счёт на оплату', date: '2026-10-05', counterparty: 'ООО «Альфа-Строй»', contractNo: 'ТО-2026/014', amount: 185000, status: 'sent', acceptanceStatus: 'not_accepted', source: 'Демо', fileName: 'Счет_1042.pdf', projectName: 'БЦ «Полярная 42»' },
  { id: 'DOC-DEMO-081', number: '081', type: 'УПД', date: '2026-10-17', counterparty: 'ООО «ЛогистикПро»', contractNo: 'ТО-2026/009', amount: 142000, status: 'signed', acceptanceStatus: 'accepted', source: 'Демо', fileName: 'УПД_081.pdf', projectName: 'ТЦ «Савёловский»' },
  { id: 'DOC-DEMO-332', number: '332', type: 'Реализация', date: '2026-10-18', counterparty: 'АО «Финком»', contractNo: 'ТО-2026/031', amount: 220000, status: 'error', acceptanceStatus: 'review', source: 'Демо', projectName: 'Офис «Центр»' },
  { id: 'DOC-DEMO-219', number: '219', type: 'Счёт на оплату', date: '2026-10-18', counterparty: 'ООО «КабельОпт»', contractNo: 'ПР-2026/019', amount: 96000, status: 'created', acceptanceStatus: 'pending', source: 'Демо', fileName: 'Счет_219.pdf', projectName: 'ТЦ «Савёловский»' },
  { id: 'DOC-DEMO-416', number: '416', type: 'Акт', date: '2026-10-20', counterparty: 'ООО «Городские системы»', contractNo: 'ТО-2026/021', amount: 210000, status: 'attention', acceptanceStatus: 'review', source: 'Демо', projectName: 'ЖК «Марс»' },
  { id: 'DOC-DEMO-095', number: '095', type: 'УПД', date: '2026-09-30', counterparty: 'ООО «Альфа-Строй»', contractNo: 'ТО-2026/014', amount: 185000, status: 'signed', acceptanceStatus: 'accepted', source: 'Демо', fileName: 'УПД_095.pdf', projectName: 'БЦ «Полярная 42»' },
];

export const demoFinanceProjects: DemoFinanceProject[] = [
  { id: 'PRJ-DEMO-042', number: 'PRJ-042', name: 'БЦ «Полярная 42»', customer: 'ООО «Альфа-Строй»', responsible: 'Ирина Волкова', contractAmount: 1850000, received: 1295000, expected: 555000, plannedExpenses: 360000, actualExpenses: 825000, status: 'attention' },
  { id: 'PRJ-DEMO-019', number: 'PRJ-019', name: 'ТЦ «Савёловский»', customer: 'ООО «ЛогистикПро»', responsible: 'Алексей Морозов', contractAmount: 1420000, received: 1136000, expected: 284000, plannedExpenses: 96000, actualExpenses: 645000, status: 'stable' },
  { id: 'PRJ-DEMO-027', number: 'PRJ-027', name: 'Склад «Южный»', customer: 'ООО «СкладИнвест»', responsible: 'Максим Петров', contractAmount: 3100000, received: 980000, expected: 820000, plannedExpenses: 1150000, actualExpenses: 1460000, status: 'risk' },
  { id: 'PRJ-DEMO-031', number: 'PRJ-031', name: 'Офис «Центр»', customer: 'АО «Финком»', responsible: 'Ирина Волкова', contractAmount: 2160000, received: 1512000, expected: 648000, plannedExpenses: 410000, actualExpenses: 1030000, status: 'stable' },
];

export const demoPlanningEvents: PlanningEvent[] = [
  { id: 'PL-DEMO-01', date: '2026-10-20', kind: 'Просрочка', title: 'Просроченное поступление', counterparty: 'ООО «Альфа-Строй»', projectName: 'БЦ «Полярная 42»', contractNo: 'ТО-2026/014', amount: 185000, direction: 'in' },
  { id: 'PL-DEMO-09', date: '2026-10-21', kind: 'Поступление', title: 'Оплата этапа работ', counterparty: 'ООО «МонтажСервис»', projectName: 'ЖК «Северный»', contractNo: 'ПР-2026/044', amount: 255000, direction: 'in' },
  { id: 'PL-DEMO-02', date: '2026-10-23', kind: 'Поступление', title: 'Этап после монтажа', counterparty: 'АО «Финком»', projectName: 'Офис «Центр»', contractNo: 'ПР-2026/031', amount: 420000, direction: 'in' },
  { id: 'PL-DEMO-03', date: '2026-10-24', kind: 'Закупка', title: 'Оборудование для монтажа', counterparty: 'ТД «Рубеж»', projectName: 'Склад «Южный»', contractNo: 'ПР-2026/027', amount: 315000, direction: 'out' },
  { id: 'PL-DEMO-04', date: '2026-10-28', kind: 'Выплата', title: 'Материалы', counterparty: 'ООО «КабельОпт»', projectName: 'ТЦ «Савёловский»', contractNo: 'ПР-2026/019', amount: 96000, direction: 'out' },
  { id: 'PL-DEMO-08', date: '2026-10-29', kind: 'Закупка', title: 'Аванс за оборудование', counterparty: 'ООО «СигналКомплект»', projectName: 'Склад «Южный»', contractNo: 'ПР-2026/027', amount: 520000, direction: 'out' },
  { id: 'PL-DEMO-05', date: '2026-10-30', kind: 'Налог', title: 'Налоговый платёж', counterparty: 'ФНС России', projectName: 'Общие расходы', contractNo: 'Налоговый календарь', amount: 280000, direction: 'out' },
  { id: 'PL-DEMO-06', date: '2026-11-02', kind: 'Поступление', title: 'Абонентская плата за ноябрь', counterparty: 'ООО «Городские системы»', projectName: 'ЖК «Марс»', contractNo: 'ТО-2026/021', amount: 210000, direction: 'in' },
  { id: 'PL-DEMO-07', date: '2026-11-05', kind: 'Закупка', title: 'Оборудование и комплектующие', counterparty: 'ООО «СигналКомплект»', projectName: 'Склад «Южный»', contractNo: 'ПР-2026/027', amount: 440000, direction: 'out' },
];

export const demoOpeningBalance = 520000;
