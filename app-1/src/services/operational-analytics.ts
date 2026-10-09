import type { Project, KanbanColumn, BankGuaranteeStatus, ProjectAssignees } from '@/types/project';
import type { MonthlyProject } from '@/types/monthly-project';
import type { ProjectTask } from '@/types/project-tasks';
import { COLUMN_LABELS } from '@/types/kanban-guards';

// ==========================================================
// Операционная аналитика (блок E плана): воронка, просрочки,
// загрузка команды, маржинальность, постгарантия.
// Всё считается из реальных данных проектов / ТО / задач.
// ==========================================================

const DAY = 86_400_000;

export const FUNNEL_ORDER: KanbanColumn[] = [
  'incoming', 'sales_quiz', 'cp_approval', 'supply', 'installation',
  'mounting', 'commissioning', 'handover_112', 'documents', 'maintenance',
];

const CLOSED: KanbanColumn[] = ['completed', 'cancelled', 'archived'];

export function daysBetween(a: Date | string, b: Date | string): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / DAY);
}

export function daysLeft(date?: string, now: Date = new Date()): number | undefined {
  if (!date) return undefined;
  return Math.ceil((new Date(date).getTime() - now.getTime()) / DAY);
}

export function isActive(p: Project): boolean {
  return !CLOSED.includes(p.column);
}

// ── Воронка по этапам ──

export interface FunnelStageRow {
  column: KanbanColumn;
  label: string;
  count: number;
  /** Сумма подписанных/предложенных КП на этапе */
  amount: number;
  /** Конверсия в следующий этап (сколько проектов дошли дальше), % */
  conversion: number;
  /** Средний возраст проектов на этапе, дней */
  avgAgeDays: number;
}

export function cpAmount(p: Project): number {
  const versions = p.sales.cp_versions || [];
  const last = versions[versions.length - 1];
  const fromVersion = (last?.total_one_time || 0) + (last?.total_monthly || 0);
  return fromVersion || p.sales.tender_price_final || p.sales.cp_price_override || 0;
}

export function buildFunnel(projects: Project[], now = new Date()): FunnelStageRow[] {
  const stageIndex = (c: KanbanColumn) => FUNNEL_ORDER.indexOf(c);
  const reachedIndex = (p: Project) =>
    p.column === 'completed' ? FUNNEL_ORDER.length : stageIndex(p.column);

  return FUNNEL_ORDER.map((column, i) => {
    const onStage = projects.filter((p) => p.column === column);
    const reachedHere = projects.filter((p) => p.column !== 'cancelled' && reachedIndex(p) >= i);
    const reachedNext = projects.filter((p) => p.column !== 'cancelled' && reachedIndex(p) >= i + 1);
    const ages = onStage.map((p) => daysBetween(p.updated_at || p.created_at, now));
    return {
      column,
      label: COLUMN_LABELS[column],
      count: onStage.length,
      amount: onStage.reduce((s, p) => s + cpAmount(p), 0),
      conversion: reachedHere.length ? Math.round((reachedNext.length / reachedHere.length) * 100) : 0,
      avgAgeDays: ages.length ? Math.round(ages.reduce((a, b) => a + b, 0) / ages.length) : 0,
    };
  });
}

// ── Просрочки и риски ──

export type RiskKind = 'deadline' | 'supply' | 'payment' | 'tender' | 'bg' | 'warranty' | 'monthly';
export type RiskLevel = 'overdue' | 'soon';

export interface RiskRow {
  id: string;
  kind: RiskKind;
  level: RiskLevel;
  entity: string;
  entityId: string;
  isMonthly: boolean;
  what: string;
  date?: string;
  days: number; // отрицательные = просрочено
  owner?: string;
}

export const RISK_KIND_LABELS: Record<RiskKind, string> = {
  deadline: 'Срок этапа',
  supply: 'Поставка',
  payment: 'Оплата',
  tender: 'Торги',
  bg: 'Банковская гарантия',
  warranty: 'Гарантия',
  monthly: 'Ежемесячные услуги',
};

const SOON_DAYS = 7;

export function buildRisks(projects: Project[], monthly: MonthlyProject[], now = new Date()): RiskRow[] {
  const rows: RiskRow[] = [];

  const push = (r: Omit<RiskRow, 'level'> & { level?: RiskLevel }) => {
    const level: RiskLevel = r.days < 0 ? 'overdue' : 'soon';
    if (r.days > SOON_DAYS) return;
    rows.push({ ...r, level });
  };

  for (const p of projects) {
    if (!isActive(p)) continue;
    const owner = p.assignees?.object_manager?.name || p.assignees?.head_manager?.name;

    const stageDeadline = p.stage_deadlines?.[p.column] || p.deadline;
    const dl = daysLeft(stageDeadline, now);
    if (dl !== undefined) {
      push({
        id: `${p.id}-deadline`, kind: 'deadline', entity: p.title, entityId: p.id, isMonthly: false,
        what: `Этап «${COLUMN_LABELS[p.column]}»`, date: stageDeadline, days: dl, owner,
      });
    }

    const delivery = p.supply.delivery_expected_at;
    if (delivery && !p.supply.delivery_arrived_at) {
      const d = daysLeft(delivery, now)!;
      push({
        id: `${p.id}-supply`, kind: 'supply', entity: p.title, entityId: p.id, isMonthly: false,
        what: 'Поставка оборудования не поступила', date: delivery, days: d,
        owner: p.assignees?.supply?.name,
      });
    }

    if (p.sales.tender_submission_deadline && p.sales.tender_result !== 'won' && p.sales.tender_result !== 'lost') {
      const d = daysLeft(p.sales.tender_submission_deadline, now)!;
      push({
        id: `${p.id}-tender`, kind: 'tender', entity: p.title, entityId: p.id, isMonthly: false,
        what: `Подача заявки${p.sales.tender_number ? ` № ${p.sales.tender_number}` : ''}`,
        date: p.sales.tender_submission_deadline, days: d, owner,
      });
    }

    if (p.sales.bg_required && p.sales.bg_valid_until) {
      const d = daysLeft(p.sales.bg_valid_until, now)!;
      if (d <= 30) {
        rows.push({
          id: `${p.id}-bg`, kind: 'bg', level: d < 0 ? 'overdue' : 'soon', entity: p.title, entityId: p.id,
          isMonthly: false, what: `Истекает БГ${p.sales.bg_bank ? ` (${p.sales.bg_bank})` : ''}`,
          date: p.sales.bg_valid_until, days: d, owner,
        });
      }
    }

    const warrantyUntil = p.aftercare?.warranty_until;
    if (warrantyUntil) {
      const d = daysLeft(warrantyUntil, now)!;
      if (d >= 0 && d <= 60) {
        rows.push({
          id: `${p.id}-warranty`, kind: 'warranty', level: 'soon', entity: p.title, entityId: p.id,
          isMonthly: false, what: 'Заканчивается гарантия — предложить ТО', date: warrantyUntil, days: d, owner,
        });
      }
    }
  }

  for (const m of monthly) {
    if (m.status === 'archived' || m.status === 'completed') continue;
    if (m.payment_status === 'overdue') {
      rows.push({
        id: `${m.id}-payment`, kind: 'payment', level: 'overdue', entity: m.title, entityId: m.id,
        isMonthly: true, what: `Просрочена оплата ${fmtRub(m.monthly_amount)}`, days: -1,
        owner: m.engineer_name,
      });
    }
    const end = daysLeft(m.contract_end_date, now);
    if (end !== undefined && end <= 45) {
      rows.push({
        id: `${m.id}-renewal`, kind: 'monthly', level: end < 0 ? 'overdue' : 'soon', entity: m.title,
        entityId: m.id, isMonthly: true, what: 'Перезаключение договора ТО', date: m.contract_end_date,
        days: end, owner: m.engineer_name,
      });
    }
    if (m.force_majeure) {
      rows.push({
        id: `${m.id}-fm`, kind: 'monthly', level: 'overdue', entity: m.title, entityId: m.id,
        isMonthly: true, what: 'Форс-мажор на объекте', days: 0, owner: m.engineer_name,
      });
    }
  }

  return rows.sort((a, b) => a.days - b.days);
}

// ── Загрузка команды ──

export interface WorkloadRow {
  /** Уникальный ключ строки (сотрудник + роль) */
  key: string;
  /** ФИО сотрудника или «Не назначен» */
  name: string;
  /** Роль/должность, на которую заведена задача (как в шаблоне процесса) */
  role: string;
  todo: number;
  inProgress: number;
  overdue: number;
  blocking: number;
  projects: number;
  total: number;
}

/**
 * Соответствие роли из шаблона задач слоту команды проекта.
 * Позволяет показать конкретного сотрудника, а не только название роли.
 */
export const TASK_ROLE_TO_ASSIGNEE: Record<string, keyof ProjectAssignees> = {
  'Менеджер': 'object_manager',
  'Менеджер объекта': 'object_manager',
  'Гл. менеджер': 'head_manager',
  'Главный менеджер': 'head_manager',
  'Инженер': 'engineer',
  'Инженер ПНР': 'engineer',
  'Сервисная служба': 'engineer',
  'Проектировщик': 'designer',
  'Снабжение': 'supply',
  'Снабжение и склад': 'supply',
  'Бухгалтер': 'accountant',
  'Помощник бухгалтера': 'accountant',
  'Главный бухгалтер': 'accountant',
  'Монтажная бригада': 'installation_team',
};

export const INSTALLATION_TASK_STAGES: KanbanColumn[] = [
  'mounting', 'installation', 'commissioning', 'handover_112',
];

export function isInstallationTask(task: Pick<ProjectTask, 'stage'>): boolean {
  return INSTALLATION_TASK_STAGES.includes(task.stage);
}

/**
 * Загрузка команды считается по открытым задачам (todo + in_progress) всех
 * проектов в области видимости. Исполнитель определяется так:
 * роль задачи → слот команды проекта → конкретный сотрудник. Если по этой роли
 * в проекте никого не назначили, задача попадает в строку «Не назначен».
 */
export function buildWorkload(
  tasks: ProjectTask[],
  projects: Project[] = [],
  now = new Date(),
  monthly: MonthlyProject[] = [],
): WorkloadRow[] {
  const byProject = new Map(projects.map((p) => [String(p.id), p]));
  // Задачи договоров ТО приходят с project_id вида `monthly:<id>` —
  // исполнителя по инженерным ролям берём из назначенного инженера договора.
  const byMonthly = new Map(monthly.map((m) => [`monthly:${m.id}`, m]));
  const map = new Map<string, WorkloadRow & { _projects: Set<string> }>();

  for (const t of tasks) {
    if (t.status === 'done') continue;
    const role = t.assignee_role || '—';
    const slot = TASK_ROLE_TO_ASSIGNEE[role];
    const project = byProject.get(String(t.project_id));
    const mp = byMonthly.get(String(t.project_id));
    const employee = slot ? project?.assignees?.[slot] : undefined;
    const name = employee?.name
      || (slot === 'engineer' ? mp?.engineer_name : undefined)
      || 'Не назначен';

    const key = `${name}|${role}`;

    let row = map.get(key);
    if (!row) {
      row = { key, name, role, todo: 0, inProgress: 0, overdue: 0, blocking: 0, projects: 0, total: 0, _projects: new Set() };
      map.set(key, row);
    }
    if (t.status === 'in_progress') row.inProgress++; else row.todo++;
    row.total++;
    if (t.deadline && new Date(t.deadline).getTime() < now.getTime()) row.overdue++;
    if (t.blocking) row.blocking++;
    row._projects.add(t.project_id);
  }

  return [...map.values()]
    .map(({ _projects, ...r }) => ({ ...r, projects: _projects.size }))
    .sort((a, b) => b.total - a.total);
}


// ── Маржинальность проектов ──

export interface ProfitRow {
  id: string;
  title: string;
  client: string;
  column: KanbanColumn;
  revenue: number;
  purchase: number;
  /** Комиссия банка за БГ */
  bgCommission: number;
  margin: number;
  marginPercent: number;
}

/** Комиссия банка за выдачу БГ — прямой расход проекта. */
export function bgCommissionAmount(p: Project): number {
  if (!p.sales.bg_required) return 0;
  return Math.round((p.sales.bg_amount || 0) * ((p.sales.bg_commission_percent || 0) / 100));
}

export function buildProfitability(projects: Project[]): ProfitRow[] {
  return projects
    .map((p) => {
      const revenue = cpAmount(p);
      const selected = (p.supply.supplier_offers || []).find((o) => o.status === 'selected');
      const purchase = selected?.amount || 0;
      const bgCommission = bgCommissionAmount(p);
      const margin = revenue - purchase - bgCommission;
      return {
        id: p.id, title: p.title, client: p.client_name, column: p.column,
        revenue, purchase, bgCommission, margin,
        marginPercent: revenue ? Math.round((margin / revenue) * 100) : 0,
      };
    })
    .filter((r) => r.revenue > 0 || r.purchase > 0)
    .sort((a, b) => b.revenue - a.revenue);
}

// ── Сводные KPI ──

export interface OperationalKPI {
  activeProjects: number;
  wonThisMonth: number;
  avgSalesCycleDays: number;
  overdueCount: number;
  openTasks: number;
  blockingTasks: number;
  warrantyClaims: number;
  monthlyRecurring: number;
  monthlyActive: number;
  conversionToContract: number;
  /** Действующие банковские гарантии: количество и сумма обязательств */
  bgActiveCount: number;
  bgActiveAmount: number;
  /** Расход на комиссии банков за БГ */
  bgCommissionTotal: number;
  /** БГ, требующие внимания (не получены / истекают) */
  bgAttention: number;
}

export function buildKPI(
  projects: Project[], monthly: MonthlyProject[], tasks: ProjectTask[], risks: RiskRow[],
  now = new Date(),
): OperationalKPI {
  const active = projects.filter(isActive);
  const contractIndex = FUNNEL_ORDER.indexOf('supply');
  const reachedContract = projects.filter(
    (p) => p.column !== 'cancelled' && p.column !== 'archived' && (p.column === 'completed' || FUNNEL_ORDER.indexOf(p.column) >= contractIndex),
  );

  const cycles = projects
    .filter((p) => p.column === 'completed')
    .map((p) => daysBetween(p.created_at, p.updated_at || now))
    .filter((d) => d >= 0);

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const openTasks = tasks.filter((t) => t.status !== 'done');
  const activeMonthly = monthly.filter((m) => m.status !== 'archived' && m.status !== 'completed');
  const bgRegistry = buildBgRegistry(projects, now);

  return {
    activeProjects: active.length,
    wonThisMonth: reachedContract.filter((p) => new Date(p.updated_at || p.created_at).getTime() >= monthStart).length,
    avgSalesCycleDays: cycles.length ? Math.round(cycles.reduce((a, b) => a + b, 0) / cycles.length) : 0,
    overdueCount: risks.filter((r) => r.level === 'overdue').length,
    openTasks: openTasks.length,
    blockingTasks: openTasks.filter((t) => t.blocking).length,
    warrantyClaims: projects.reduce((s, p) => s + (p.aftercare?.claims?.length || 0), 0),
    monthlyRecurring: activeMonthly.reduce((s, m) => s + (m.monthly_amount || 0), 0),
    monthlyActive: activeMonthly.length,
    conversionToContract: projects.length ? Math.round((reachedContract.length / projects.length) * 100) : 0,
    bgActiveCount: bgRegistry.filter((b) => b.status === 'received' && !b.returned).length,
    bgActiveAmount: bgRegistry
      .filter((b) => b.status === 'received' && !b.returned)
      .reduce((s, b) => s + b.amount, 0),
    bgCommissionTotal: bgRegistry.reduce((s, b) => s + b.commission, 0),
    bgAttention: bgRegistry.filter((b) => b.attention).length,
  };
}

// ── Реестр банковских гарантий ──

export interface BgRegistryRow {
  projectId: string;
  requestNumber: string;
  title: string;
  client: string;
  bank?: string;
  number?: string;
  amount: number;
  commission: number;
  commissionPercent: number;
  validUntil?: string;
  daysLeft?: number;
  status: BankGuaranteeStatus;
  fileUploaded: boolean;
  returned: boolean;
  tenderNumber?: string;
  /** Требует внимания: не получена, файла нет, истекает <= 30 дн. или истекла */
  attention: boolean;
}

export function buildBgRegistry(projects: Project[], now = new Date()): BgRegistryRow[] {
  return projects
    .filter((p) => p.sales.bg_required)
    .map((p) => {
      const s = p.sales;
      const dl = daysLeft(s.bg_valid_until, now);
      const status = (s.bg_status || 'none') as BankGuaranteeStatus;
      const returned = !!s.bg_returned;
      const attention = !returned && (
        status !== 'received' || !s.bg_file_uploaded || (dl !== undefined && dl <= 30)
      );
      return {
        projectId: p.id,
        requestNumber: p.request_number,
        title: p.title,
        client: p.client_name,
        bank: s.bg_bank,
        number: s.bg_number,
        amount: s.bg_amount || 0,
        commission: bgCommissionAmount(p),
        commissionPercent: s.bg_commission_percent || 0,
        validUntil: s.bg_valid_until,
        daysLeft: dl,
        status,
        fileUploaded: !!s.bg_file_uploaded,
        returned,
        tenderNumber: s.tender_number,
        attention,
      };
    })
    .sort((a, b) => Number(b.attention) - Number(a.attention) || (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999));
}

// ── Постгарантия / допродажи ──

export interface AftercareStats {
  completed: number;
  underWarranty: number;
  offered: number;
  upsellWon: number;
  claimsOpen: number;
  claimsTotal: number;
}

export function buildAftercareStats(projects: Project[], now = new Date()): AftercareStats {
  const completed = projects.filter((p) => p.column === 'completed');
  let underWarranty = 0, offered = 0, upsellWon = 0, claimsOpen = 0, claimsTotal = 0;
  for (const p of completed) {
    const a = p.aftercare;
    if (a?.warranty_until && new Date(a.warranty_until).getTime() > now.getTime()) underWarranty++;
    if (a?.offer_maintenance || a?.offer_monitoring || a?.offer_channels || a?.offer_upgrade) offered++;
    if (a?.upsell_status === 'won' || a?.monthly_project_id) upsellWon++;
    for (const c of a?.claims || []) {
      claimsTotal++;
      if (c.status !== 'closed') claimsOpen++;
    }
  }
  return { completed: completed.length, underWarranty, offered, upsellWon, claimsOpen, claimsTotal };
}

export function fmtRub(n: number): string {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(n);
}

export function fmtShort(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)} млн ₽`;
  if (Math.abs(n) >= 1_000) return `${Math.round(n / 1_000)} тыс ₽`;
  return `${n} ₽`;
}

// ── Ежемесячные услуги (ТО и каналы связи) ──

export interface MonthlyStageRow {
  key: string;
  label: string;
  count: number;
  amount: number;
}

export interface MonthlyContractRow {
  id: string;
  title: string;
  client: string;
  objects: number;
  amount: number;
  status: string;
  statusLabel: string;
  paymentStatus: 'paid' | 'unpaid' | 'overdue';
  lifecycle: 'active' | 'suspended' | 'terminated';
  engineer?: string;
  contractEnd?: string;
  daysToEnd?: number;
  forceMajeure: boolean;
  /** Подтверждено ли ТО в текущем расчётном цикле */
  currentCycleConfirmed: boolean;
  currentCyclePaid: boolean;
  attention: boolean;
}

export interface MonthlyStats {
  /** Действующие договоры (не завершён/архив, не расторгнут) */
  activeCount: number;
  suspendedCount: number;
  terminatedCount: number;
  /** MRR по действующим договорам */
  mrr: number;
  /** Средний чек в месяц */
  avgTicket: number;
  /** Объектов (адресов) на обслуживании */
  objectsCount: number;
  /** В работе (до выхода в цикл) */
  inPipeline: number;
  pipelineMrr: number;
  /** Оплата */
  paidCount: number;
  unpaidCount: number;
  overdueCount: number;
  overdueAmount: number;
  /** Перезаключение ближайшие 45 дней */
  renewalsSoon: number;
  forceMajeureCount: number;
  /** Текущий расчётный месяц */
  cyclesThisMonth: number;
  cyclesPaidThisMonth: number;
  cyclesPaidAmount: number;
  cyclesExpectedAmount: number;
  cyclesConfirmedThisMonth: number;
  /** Незакрытые АВР по всем циклам */
  openIncidents: number;
  stages: MonthlyStageRow[];
  contracts: MonthlyContractRow[];
}

const MONTHLY_STAGE_LABELS: Record<string, string> = {
  cp: 'Формирование КП',
  contract_draft: 'Формирование договора',
  draft: 'Подписание договора',
  work_start: 'Начало работ',
  recurring: 'Ежемесячные (цикл)',
  payment: 'Оплата (контроль)',
  completed: 'Завершён',
};

const MONTHLY_STAGE_ORDER = ['cp', 'contract_draft', 'draft', 'work_start', 'recurring', 'payment', 'completed'];
const MONTHLY_LIVE_STAGES = ['work_start', 'recurring', 'payment'];

export function buildMonthlyStats(monthly: MonthlyProject[], now = new Date()): MonthlyStats {
  const y = now.getFullYear();
  const mo = now.getMonth() + 1;

  const notClosed = monthly.filter((m) => m.status !== 'completed' && m.status !== 'archived');
  const live = notClosed.filter(
    (m) => MONTHLY_LIVE_STAGES.includes(m.status) && m.lifecycle_state !== 'terminated',
  );
  const pipeline = notClosed.filter((m) => !MONTHLY_LIVE_STAGES.includes(m.status));

  const mrr = live
    .filter((m) => m.lifecycle_state !== 'suspended')
    .reduce((s, m) => s + (m.monthly_amount || 0), 0);

  let cyclesThisMonth = 0, cyclesPaidThisMonth = 0, cyclesPaidAmount = 0,
    cyclesExpectedAmount = 0, cyclesConfirmedThisMonth = 0, openIncidents = 0;

  const contracts: MonthlyContractRow[] = notClosed.map((m) => {
    const cycle = (m.cycles || []).find((c) => c.period_year === y && c.period_month === mo);
    const extras = (cycle?.extras || []).filter((e) => e.in_upd).reduce((s, e) => s + e.amount, 0);
    const cycleAmount = (cycle?.amount || 0) + extras;
    if (cycle) {
      cyclesThisMonth++;
      if (cycle.paid) { cyclesPaidThisMonth++; cyclesPaidAmount += cycleAmount; }
      else cyclesExpectedAmount += cycleAmount;
      if (cycle.survey?.investigation_done) cyclesConfirmedThisMonth++;
    }
    for (const c of m.cycles || []) {
      openIncidents += (c.survey?.incidents || []).filter((i) => !i.closed).length;
    }
    const dl = daysLeft(m.contract_end_date, now);
    const lifecycle = m.lifecycle_state || 'active';
    const attention = m.payment_status === 'overdue' || m.force_majeure
      || lifecycle !== 'active' || (dl !== undefined && dl <= 45);
    return {
      id: m.id,
      title: m.title,
      client: m.client_name,
      objects: (m.addresses || []).length,
      amount: m.monthly_amount || 0,
      status: m.status,
      statusLabel: MONTHLY_STAGE_LABELS[m.status] || m.status,
      paymentStatus: m.payment_status || 'unpaid',
      lifecycle,
      engineer: m.engineer_name,
      contractEnd: m.contract_end_date,
      daysToEnd: dl,
      forceMajeure: !!m.force_majeure,
      currentCycleConfirmed: !!cycle?.survey?.investigation_done,
      currentCyclePaid: !!cycle?.paid,
      attention,
    };
  });

  const stages: MonthlyStageRow[] = MONTHLY_STAGE_ORDER.map((key) => {
    const rows = monthly.filter((m) => (m.status === 'archived' ? 'completed' : m.status) === key);
    return {
      key,
      label: MONTHLY_STAGE_LABELS[key] || key,
      count: rows.length,
      amount: rows.reduce((s, m) => s + (m.monthly_amount || 0), 0),
    };
  });

  const overdue = notClosed.filter((m) => m.payment_status === 'overdue');

  return {
    activeCount: live.filter((m) => m.lifecycle_state !== 'suspended').length,
    suspendedCount: notClosed.filter((m) => m.lifecycle_state === 'suspended').length,
    terminatedCount: monthly.filter((m) => m.lifecycle_state === 'terminated').length,
    mrr,
    avgTicket: live.length ? Math.round(mrr / Math.max(1, live.filter((m) => m.lifecycle_state !== 'suspended').length)) : 0,
    objectsCount: live.reduce((s, m) => s + (m.addresses || []).length, 0),
    inPipeline: pipeline.length,
    pipelineMrr: pipeline.reduce((s, m) => s + (m.monthly_amount || 0), 0),
    paidCount: notClosed.filter((m) => m.payment_status === 'paid').length,
    unpaidCount: notClosed.filter((m) => m.payment_status === 'unpaid').length,
    overdueCount: overdue.length,
    overdueAmount: overdue.reduce((s, m) => s + (m.monthly_amount || 0), 0),
    renewalsSoon: notClosed.filter((m) => {
      const d = daysLeft(m.contract_end_date, now);
      return d !== undefined && d <= 45;
    }).length,
    forceMajeureCount: notClosed.filter((m) => m.force_majeure).length,
    cyclesThisMonth,
    cyclesPaidThisMonth,
    cyclesPaidAmount,
    cyclesExpectedAmount,
    cyclesConfirmedThisMonth,
    openIncidents,
    stages,
    contracts: contracts.sort(
      (a, b) => Number(b.attention) - Number(a.attention) || b.amount - a.amount,
    ),
  };
}
