import type {
  FinanceKPI, CashFlowMonth, FunnelStage, Debtor,
  SubscriptionPayment, ProjectEconomics, PayableBill,
} from '@/types/finance';

export const mockKPI: FinanceKPI = {
  revenueForcast: 8_450_000,
  accountsReceivable: 1_230_000,
  receivableGrowing: true,
  freeCash: 2_780_000,
  netMargin: 24.5,
};

export const mockCashFlow: CashFlowMonth[] = [
  { month: 'Сен', income: 1_200_000, expense: 800_000 },
  { month: 'Окт', income: 1_450_000, expense: 950_000 },
  { month: 'Ноя', income: 1_100_000, expense: 1_200_000 },
  { month: 'Дек', income: 1_800_000, expense: 1_100_000 },
  { month: 'Янв', income: 900_000, expense: 1_050_000 },
  { month: 'Фев', income: 1_600_000, expense: 1_300_000 },
];

export const mockFunnel: FunnelStage[] = [
  { stage: 'Продажи', amount: 1_200_000 },
  { stage: 'Снабжение', amount: 3_100_000 },
  { stage: 'Монтаж', amount: 2_400_000 },
  { stage: 'Сдача 112', amount: 1_100_000 },
  { stage: 'ТО', amount: 650_000 },
];

export const mockDebtors: Debtor[] = [
  { id: 'd1', object: 'БЦ «Полярная 42»', client: 'ООО «Альфа-Строй»', amount: 450_000, overdueDays: 18, projectStage: 'Сдача 112' },
  { id: 'd2', object: 'ТЦ «Савёловский»', client: 'ИП Козлов А.В.', amount: 280_000, overdueDays: 7, projectStage: 'Монтаж' },
  { id: 'd3', object: 'Склад «Южный»', client: 'ООО «ЛогистикПро»', amount: 120_000, overdueDays: 32, projectStage: 'ТО' },
  { id: 'd4', object: 'Офис «Центр»', client: 'АО «Финком»', amount: 380_000, overdueDays: 0, projectStage: 'Сдача 112' },
];

export const mockSubscriptions: SubscriptionPayment[] = [
  {
    objectId: 'o1', objectName: 'БЦ «Полярная 42»',
    payments: { 'Сен': 'paid', 'Окт': 'paid', 'Ноя': 'paid', 'Дек': 'paid', 'Янв': 'invoiced', 'Фев': 'debt' },
  },
  {
    objectId: 'o2', objectName: 'ТЦ «Савёловский»',
    payments: { 'Сен': 'paid', 'Окт': 'paid', 'Ноя': 'paid', 'Дек': 'invoiced', 'Янв': 'debt', 'Фев': 'debt' },
  },
  {
    objectId: 'o3', objectName: 'Склад «Южный»',
    payments: { 'Сен': 'paid', 'Окт': 'paid', 'Ноя': 'paid', 'Дек': 'paid', 'Янв': 'paid', 'Фев': 'invoiced' },
  },
  {
    objectId: 'o4', objectName: 'Офис «Центр»',
    payments: { 'Сен': 'paid', 'Окт': 'paid', 'Ноя': 'debt', 'Дек': 'debt', 'Янв': 'debt', 'Фев': 'debt' },
  },
];

export const mockProjectEconomics: ProjectEconomics = {
  id: 'p1', name: 'БЦ «Полярная 42»',
  incomes: [
    { label: 'Аванс', amount: 600_000 },
    { label: 'Оплата после монтажа', amount: 400_000 },
    { label: 'Финальный расчёт', amount: 450_000 },
  ],
  directCosts: [
    { label: 'Закупка оборудования', amount: 520_000 },
    { label: 'ЗП монтажников', amount: 180_000 },
  ],
  indirectCosts: [
    { label: 'Налоги', amount: 85_000 },
    { label: 'Логистика', amount: 35_000 },
    { label: 'Связь', amount: 12_000 },
  ],
  plannedProfit: 320_000,
  actualProfit: 218_000,
};

export const mockPayableBills: PayableBill[] = [
  { id: 'b1', supplier: 'ТД «Рубеж»', invoiceNumber: 'СЧ-2026-0090', amount: 145_000, dueDate: '2026-02-15', projectTag: '#Полярная_42', priority: 'high', aiNote: 'Срочно: задержка оплаты сорвёт поставку датчиков для монтажа 18.02' },
  { id: 'b2', supplier: 'Hikvision RU', invoiceNumber: 'СЧ-2026-0102', amount: 84_000, dueDate: '2026-02-20', projectTag: '#Речной', priority: 'medium' },
  { id: 'b3', supplier: 'ООО «КабельОпт»', invoiceNumber: 'СЧ-2026-0115', amount: 56_000, dueDate: '2026-02-28', projectTag: '#Савёловский', priority: 'low' },
  { id: 'b4', supplier: 'Провайдер «Линк»', invoiceNumber: 'СЧ-2026-0118', amount: 18_000, dueDate: '2026-02-14', projectTag: '#ТО_Все', priority: 'high', aiNote: 'Неоплата отключит мониторинг на 4 объектах' },
];

export const mockAIInsights = [
  {
    type: 'warning' as const,
    title: 'Прогноз кассового разрыва',
    text: 'Через 10 дней планируются крупные закупки для проекта «Склад Южный», но ожидаемых поступлений недостаточно. Рекомендую ускорить сбор дебиторки по объектам ТО.',
  },
  {
    type: 'alert' as const,
    title: 'Аномалия маржинальности',
    text: 'Проект «Офис Центр» имеет маржинальность ниже 10%, хотя средняя по компании — 25%. Проверьте избыточные закупки материалов.',
  },
];

/* ── Revenue Analytics ── */
export const mockRevenueComparison: import('@/types/finance').RevenueComparison[] = [
  { period: 'Сен', current: 1_200_000, previous: 1_050_000 },
  { period: 'Окт', current: 1_450_000, previous: 1_300_000 },
  { period: 'Ноя', current: 1_100_000, previous: 1_250_000 },
  { period: 'Дек', current: 1_800_000, previous: 1_400_000 },
  { period: 'Янв', current: 900_000, previous: 980_000 },
  { period: 'Фев', current: 1_600_000, previous: 1_350_000 },
];

export const mockRevenueStructure: import('@/types/finance').RevenueStructureItem[] = [
  { category: 'Монтажи', amount: 3_200_000, color: 'hsl(var(--primary))' },
  { category: 'Продажа оборудования', amount: 1_800_000, color: 'hsl(var(--status-info))' },
  { category: 'ТО (абонентское)', amount: 1_950_000, color: 'hsl(var(--status-success))' },
  { category: 'Мониторинг 112', amount: 850_000, color: 'hsl(var(--status-warning))' },
  { category: 'Аренда каналов', amount: 650_000, color: 'hsl(var(--muted-foreground))' },
];

export const mockQuarterForecast: import('@/types/finance').QuarterForecast = {
  quarter: 'Q2 2026',
  pipelineAmount: 4_500_000,
  contractsAmount: 3_200_000,
  total: 7_700_000,
};

/* ── Department Efficiency ── */
export const mockDepartments: import('@/types/finance').DepartmentEfficiency[] = [
  { id: 'dep1', name: 'Продажи', costs: 420_000, output: 2_800_000, outputLabel: 'Подписанные договоры', profitability: 'high' },
  { id: 'dep2', name: 'Снабжение', costs: 310_000, output: 185_000, outputLabel: 'Экономия на закупках', profitability: 'medium' },
  { id: 'dep3', name: 'Монтаж', costs: 580_000, output: 1_950_000, outputLabel: 'Закрытые акты ПНР', profitability: 'optimal' },
  { id: 'dep4', name: 'Сервис (ТО)', costs: 280_000, output: 1_200_000, outputLabel: 'Абонентская плата', profitability: 'stable' },
];

/* ── OpEx ── */
export const mockOpEx: import('@/types/finance').OpExItem[] = [
  { category: 'ФОТ', amount: 1_590_000, color: 'hsl(var(--primary))' },
  { category: 'Аренда офиса и склада', amount: 320_000, color: 'hsl(var(--status-info))' },
  { category: 'Налоги и сборы', amount: 480_000, color: 'hsl(var(--status-warning))' },
  { category: 'Маркетинг', amount: 150_000, color: 'hsl(var(--status-error))' },
  { category: 'Логистика и ГСМ', amount: 210_000, color: 'hsl(var(--muted-foreground))' },
];

export const mockBreakevenPoint = 2_750_000;

/* ── Margin Analysis ── */
export const mockTopProfitable: import('@/types/finance').ProjectMargin[] = [
  { id: 'mp1', name: 'БЦ «Полярная 42»', revenue: 1_450_000, margin: 32 },
  { id: 'mp2', name: 'ТЦ «Савёловский»', revenue: 980_000, margin: 28 },
  { id: 'mp3', name: 'Склад «Речной»', revenue: 720_000, margin: 26 },
  { id: 'mp4', name: 'Жилой комплекс «Марс»', revenue: 1_100_000, margin: 24 },
  { id: 'mp5', name: 'Офис «Динамо»', revenue: 560_000, margin: 22 },
];

export const mockLowMargin: import('@/types/finance').ProjectMargin[] = [
  { id: 'ml1', name: 'Офис «Центр»', revenue: 380_000, margin: 8 },
  { id: 'ml2', name: 'Гараж «Южный»', revenue: 210_000, margin: 5 },
  { id: 'ml3', name: 'ТЦ «Мега-Химки»', revenue: 650_000, margin: 11 },
  { id: 'ml4', name: 'Склад «Подольск»', revenue: 430_000, margin: 12 },
  { id: 'ml5', name: 'БЦ «Ленинский»', revenue: 540_000, margin: 14 },
];
