import { monthlyApi } from '@/services/monthly-projects';
import type {
  MonthlyProject,
  MonthlyServiceStatus,
  MonthlyBillingPeriod,
  MonthlyTariffEntry,
} from '@/types/monthly-project';

const day = 86_400_000;
const ymd = (offsetDays = 0) => new Date(Date.now() + offsetDays * day).toISOString().slice(0, 10);

interface SeedSpec {
  status: MonthlyServiceStatus;
  title: string;
  client_name: string;
  client_inn: string;
  client_bik: string;
  client_account: string;
  amount: number;
  billing_period: MonthlyBillingPeriod;
  addresses: { address: string; object_type: string }[];
  /** Нужен ли открытый цикл (для этапов цикла/оплаты/завершения) */
  withCycle?: boolean;
  paid?: boolean;
  tariffChange?: { amount: number; days: number };
}

const SPECS: SeedSpec[] = [
  {
    status: 'cp',
    title: 'ТЕСТ · ТО и каналы: ООО «Северный Ветер»',
    client_name: 'ООО «Северный Ветер»',
    client_inn: '7701234501',
    client_bik: '044525225',
    client_account: '40702810400000012345',
    amount: 18_000,
    billing_period: 'month',
    addresses: [{ address: 'Москва, ул. Тверская, 12, стр. 3', object_type: 'офис' }],
  },
  {
    status: 'contract_draft',
    title: 'ТЕСТ · ТО АПС: АО «Гранит-Логистик»',
    client_name: 'АО «Гранит-Логистик»',
    client_inn: '7712345602',
    client_bik: '044525593',
    client_account: '40702810900000023456',
    amount: 32_500,
    billing_period: 'month',
    addresses: [
      { address: 'Москва, Складочная ул., 1, корп. 18', object_type: 'склад' },
      { address: 'Химки, ул. Ленинградская, 29', object_type: 'склад' },
    ],
  },
  {
    status: 'draft',
    title: 'ТЕСТ · Каналы связи: ГБУ «Центр Досуга»',
    client_name: 'ГБУ «Центр Досуга»',
    client_inn: '7723456703',
    client_bik: '044525000',
    client_account: '40702810100000034567',
    amount: 12_400,
    billing_period: 'month',
    addresses: [{ address: 'Москва, ул. Профсоюзная, 104', object_type: 'учреждение' }],
  },
  {
    status: 'work_start',
    title: 'ТЕСТ · ТО РСПИ: ООО «ТехноПарк Юг»',
    client_name: 'ООО «ТехноПарк Юг»',
    client_inn: '7734567804',
    client_bik: '044525187',
    client_account: '40702810200000045678',
    amount: 27_000,
    billing_period: 'month',
    addresses: [
      { address: 'Москва, Варшавское ш., 42', object_type: 'БЦ' },
      { address: 'Подольск, ул. Кирова, 7', object_type: 'производство' },
    ],
  },
  {
    status: 'recurring',
    title: 'ТЕСТ · ТО и каналы: ООО «Мебель Плюс»',
    client_name: 'ООО «Мебель Плюс»',
    client_inn: '7745678905',
    client_bik: '044525225',
    client_account: '40702810300000056789',
    amount: 21_500,
    billing_period: 'month',
    addresses: [{ address: 'Москва, ул. Дубининская, 57, стр. 2', object_type: 'шоурум' }],
    withCycle: true,
    tariffChange: { amount: 23_500, days: 0 },
  },
  {
    status: 'payment',
    title: 'ТЕСТ · ТО АПС + каналы: ООО «Ритейл Групп»',
    client_name: 'ООО «Ритейл Групп»',
    client_inn: '7756789006',
    client_bik: '044525593',
    client_account: '40702810500000067890',
    amount: 44_000,
    billing_period: 'month',
    addresses: [
      { address: 'Москва, Кутузовский пр-т, 36', object_type: 'ТЦ' },
      { address: 'Одинцово, ул. Молодёжная, 46', object_type: 'магазин' },
      { address: 'Балашиха, ш. Энтузиастов, 1а', object_type: 'магазин' },
    ],
    withCycle: true,
  },
  {
    status: 'completed',
    title: 'ТЕСТ · ТО (завершён): ООО «Аква Сервис»',
    client_name: 'ООО «Аква Сервис»',
    client_inn: '7767890107',
    client_bik: '044525000',
    client_account: '40702810600000078901',
    amount: 15_800,
    billing_period: 'month',
    addresses: [{ address: 'Москва, ул. Автозаводская, 23к2', object_type: 'производство' }],
    withCycle: true,
    paid: true,
  },
];

/**
 * Создаёт по одной полностью заполненной тестовой карточке в каждой колонке доски ТО.
 * Идемпотентно: карточки с префиксом «ТЕСТ ·» повторно не создаются.
 */
export async function seedMonthlyTestCards(userName?: string): Promise<number> {
  const existing = monthlyApi.list();
  let created = 0;

  for (const spec of SPECS) {
    if (existing.some((p) => p.title === spec.title)) continue;

    const start = ymd(-120);
    const tariffHistory: MonthlyTariffEntry[] = [
      {
        id: `t-seed-${spec.client_inn}-0`,
        amount: spec.amount,
        effective_from: start,
        reason: 'other',
        comment: 'Изначальный тариф по договору',
        created_at: new Date().toISOString(),
      },
    ];
    if (spec.tariffChange) {
      tariffHistory.push({
        id: `t-seed-${spec.client_inn}-1`,
        amount: spec.tariffChange.amount,
        effective_from: ymd(spec.tariffChange.days),
        reason: 'indexation',
        comment: 'Индексация тарифа на новый период',
        author: userName,
        created_at: new Date().toISOString(),
      });
    }

    const patch: Partial<MonthlyProject> = {
      title: spec.title,
      client_name: spec.client_name,
      client_inn: spec.client_inn,
      client_bik: spec.client_bik,
      client_account: spec.client_account,
      client_email: `buh@${spec.client_inn}.test.ru`,
      client_phone: '+7 (495) 000-00-00',
      addresses: spec.addresses.map((a, i) => ({ id: `a${i + 1}`, ...a })),
      services: { apu: true, rspi: true, fire: spec.status !== 'draft', channels: true },
      contract_start_date: start,
      contract_end_date: ymd(245),
      billing_day: 30,
      monthly_amount: spec.tariffChange?.amount ?? spec.amount,
      billing_period: spec.billing_period,
      tariff_history: tariffHistory,
      payment_deadline_days: 10,
      notes: 'Тестовая карточка для проверки тарифов, доп. работ и периодичности.',
      status: spec.status,
    };

    const project = await monthlyApi.create(patch);
    created += 1;

    // Циклы: открываем и наполняем доп. работами, чтобы виден был разбор итога.
    if (spec.withCycle) {
      const cycle = await monthlyApi.createCycleNow(project.id);
      if (cycle) {
        await monthlyApi.addCycleExtra(
          project.id,
          cycle.id,
          { description: 'Внеплановый выезд по АВР, замена извещателя', amount: 6_500, in_upd: true },
          userName,
        );
        if (spec.paid) {
          await monthlyApi.generateDocs(project.id, cycle.id);
          await monthlyApi.markPaid(project.id, cycle.id);
        }
      }
    }

    await monthlyApi.log(project.id, 'Создана тестовая карточка (сеялка данных)', userName);
  }

  return created;
}
