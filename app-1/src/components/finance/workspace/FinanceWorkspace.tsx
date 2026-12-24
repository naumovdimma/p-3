import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Database,
  FileClock,
  FileSearch,
  Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { currentPeriod, inPeriod, localDateKey, money, monthlyProjectsForClosingMonth } from '@/lib/finance-workspace';
import { monthlyApi, subscribeMonthly } from '@/services/monthly-projects';
import { demoContracts, demoDocuments, demoPayments, demoPlanningEvents } from '@/services/finance-workspace-demo';
import { financePlansApi, type FinancePlanRecord } from '@/services/finance-plans';
import type { PeriodMode, PeriodRange } from '@/types/finance-workspace';
import { PaymentsTab } from './PaymentsTab';
import { ClosingsTab } from './ClosingsTab';
import { DocumentsTab } from './DocumentsTab';
import { ProjectFinanceTab } from './ProjectFinanceTab';
import { PlanningTab } from './PlanningTab';
import { EmptyState } from './WorkspacePrimitives';

const periodName: Record<PeriodMode, string> = { month: 'Месяц', quarter: 'Квартал', year: 'Год', custom: 'Произвольный период' };

type SummaryFocus =
  | { tab: 'closings'; filter: 'all' | 'problems' | 'documents' | 'review' | 'payment' }
  | { tab: 'payments'; filter: 'overdue' | 'payouts' }
  | { tab: 'documents'; filter: 'review' }
  | { tab: 'planning'; filter: 'payouts' }
  | null;

type MetricTone = 'neutral' | 'info' | 'warning' | 'critical' | 'positive';

function periodText(period: PeriodRange) {
  const format = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
  if (period.mode === 'month') return new Date(`${period.start}T12:00:00`).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
  if (period.mode === 'year') return period.start.slice(0, 4);
  return `${format(period.start)} — ${format(period.end)}`;
}

function MetricCard({ label, value, detail, icon: Icon, tone, onClick }: {
  label: string;
  value: string;
  detail: string;
  icon: LucideIcon;
  tone: MetricTone;
  onClick: () => void;
}) {
  const tones: Record<MetricTone, { card: string; icon: string; value: string }> = {
    neutral: { card: 'border-border/80', icon: 'bg-slate-100 text-slate-600', value: 'text-foreground' },
    info: { card: 'border-blue-200/80', icon: 'bg-blue-50 text-blue-700', value: 'text-blue-800' },
    warning: { card: 'border-amber-200/80', icon: 'bg-amber-50 text-amber-700', value: 'text-amber-800' },
    critical: { card: 'border-rose-200/80', icon: 'bg-rose-50 text-rose-700', value: 'text-rose-800' },
    positive: { card: 'border-emerald-200/70', icon: 'bg-emerald-50 text-emerald-700', value: 'text-emerald-800' },
  };
  const palette = tones[tone];
  return (
    <button type="button" onClick={onClick} className={`group flex min-h-[96px] min-w-0 items-start gap-3 rounded-xl border bg-card px-3.5 py-3 text-left shadow-sm shadow-slate-950/[0.025] transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${palette.card}`}>
      <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${palette.icon}`}><Icon size={17} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium text-muted-foreground">{label}</span>
        <span className={`mt-1 block truncate text-xl font-semibold leading-6 tabular-nums ${palette.value}`}>{value}</span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">{detail}</span>
      </span>
    </button>
  );
}

function AttentionItem({ title, detail, count, icon: Icon, tone, onClick }: {
  title: string;
  detail: string;
  count: string;
  icon: LucideIcon;
  tone: 'amber' | 'rose' | 'blue' | 'green';
  onClick: () => void;
}) {
  const colors = {
    amber: 'text-amber-700 bg-amber-50 group-hover:bg-amber-100',
    rose: 'text-rose-700 bg-rose-50 group-hover:bg-rose-100',
    blue: 'text-blue-700 bg-blue-50 group-hover:bg-blue-100',
    green: 'text-emerald-700 bg-emerald-50 group-hover:bg-emerald-100',
  };
  return (
    <button type="button" onClick={onClick} className="group flex min-w-0 items-center gap-2.5 rounded-lg border border-border/70 bg-background px-3 py-2.5 text-left transition-colors hover:border-primary/30 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${colors[tone]}`}><Icon size={15} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold">{title}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{detail}</span></span>
      <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">{count}</span>
    </button>
  );
}

export function FinanceWorkspace() {
  const [period, setPeriod] = useState<PeriodRange>(() => currentPeriod());
  const [tab, setTab] = useState('payments');
  const [summaryFocus, setSummaryFocus] = useState<SummaryFocus>(null);
  const [focusRequestId, setFocusRequestId] = useState(0);
  const [summaryRefreshKey, setSummaryRefreshKey] = useState(0);
  const [summaryPlans, setSummaryPlans] = useState<FinancePlanRecord[]>([]);
  const [summaryPlansLoading, setSummaryPlansLoading] = useState(true);
  const dates = useMemo(() => period, [period]);
  const todayKey = localDateKey();
  const [closingMonth, setClosingMonth] = useState(period.start.slice(0, 7));
  const [monthlyProjects, setMonthlyProjects] = useState(() => monthlyApi.list());
  const [contractsLoaded, setContractsLoaded] = useState(false);
  const [plansFailed, setPlansFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const sync = () => { if (active) setMonthlyProjects(monthlyApi.list()); };
    const unsubscribe = subscribeMonthly(sync);
    void monthlyApi.refresh().finally(() => {
      if (active) { sync(); setContractsLoaded(true); }
    });
    return () => { active = false; unsubscribe(); };
  }, []);

  useEffect(() => {
    const month = inPeriod(todayKey, period) ? todayKey : period.start;
    if (month) setClosingMonth(month.slice(0, 7));
  }, [period, todayKey]);

  useEffect(() => {
    let active = true;
    setSummaryPlansLoading(true);
    setPlansFailed(false);
    setSummaryPlans([]);
    financePlansApi.list(period.start, period.end).then((plans) => {
      if (active) setSummaryPlans(plans);
    }).catch(() => { if (active) setPlansFailed(true); }).finally(() => {
      if (active) setSummaryPlansLoading(false);
    });
    return () => { active = false; };
  }, [period.start, period.end, summaryRefreshKey]);

  const periodContracts = demoContracts.filter((contract) => contract.calculationMonth === closingMonth);
  const crmContracts = monthlyProjectsForClosingMonth(monthlyProjects, closingMonth);
  const contractCount = crmContracts.length + periodContracts.length;
  const waitingContracts = periodContracts.filter((contract) => ['ready', 'waiting'].includes(contract.status));
  const reviewDocuments = demoDocuments.filter((document) => inPeriod(document.date, period) && ['attention', 'error'].includes(document.status));
  const overduePayments = demoPayments.filter((payment) => inPeriod(payment.date, period) && payment.status === 'overdue');
  const overdueAmount = overduePayments.reduce((sum, payment) => sum + payment.amount, 0);
  const activePlans = summaryPlans.filter((plan) => plan.status === 'planned');
  const expensePlans = activePlans.filter((plan) => plan.direction === 'expense' && plan.plannedDate >= todayKey);
  const projectedPayouts = expensePlans.length
    ? expensePlans.reduce((sum, plan) => sum + plan.amount, 0)
    : demoPlanningEvents.filter((event) => inPeriod(event.date, period) && event.date >= todayKey && event.direction === 'out')
      .reduce((sum, event) => sum + event.amount, 0);
  const largePayouts = expensePlans.length
    ? expensePlans.filter((plan) => plan.amount >= 250_000)
    : demoPlanningEvents.filter((event) => inPeriod(event.date, period) && event.date >= todayKey && event.direction === 'out' && event.amount >= 250_000);

  const changeMode = (mode: PeriodMode) => mode === 'custom' ? setPeriod({ ...period, mode }) : setPeriod(currentPeriod(mode));
  const changeDate = (key: 'start' | 'end', value: string) => setPeriod((current) => ({ ...current, mode: 'custom', [key]: value }));
  const openSummary = (focus: Exclude<SummaryFocus, null>) => {
    setSummaryFocus(focus);
    setFocusRequestId((current) => current + 1);
    setTab(focus.tab);
  };

  return (
    <div className="h-full overflow-auto bg-muted/30 px-3 py-3 sm:px-5 lg:px-6">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-3.5">
        <header className="flex flex-col justify-between gap-3 border-b border-border/80 pb-3 xl:flex-row xl:items-end">
          <p className="max-w-xl text-sm leading-5 text-muted-foreground">Контроль закрытий, оплат, документов и финансовых рисков</p>
          <div className="flex flex-wrap items-center gap-2 xl:justify-end">
            <span role="note" tabIndex={0} aria-label="Демо-режим. Финансовые примеры не являются реальными данными" title="Примеры операций и статусов 1С условны и не синхронизированы. Планы CRM хранятся отдельно." className="inline-flex h-8 cursor-help items-center rounded-full border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-800">Демо-режим</span>
            <div role="status" aria-label="Статус 1С: не подключена" title="Источник бухгалтерских данных пока не подключён" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border/80 bg-card px-2.5 text-xs font-medium text-muted-foreground">
              <Database size={13} aria-hidden="true" /><span>1С не подключена</span>
            </div>
            <Select value={period.mode} onValueChange={(value) => changeMode(value as PeriodMode)}>
              <SelectTrigger aria-label="Период" className="h-8 w-[155px] bg-card text-xs"><CalendarDays size={14} className="mr-2 shrink-0" /><SelectValue /></SelectTrigger>
              <SelectContent>{(Object.entries(periodName) as [PeriodMode, string][]).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
            </Select>
            {period.mode === 'custom' ? (
              <div className="flex items-center gap-1">
                <Input aria-label="Начало периода" type="date" value={period.start} onChange={(event) => changeDate('start', event.target.value)} className="h-8 w-[135px] bg-card text-xs" />
                <span className="text-muted-foreground">—</span>
                <Input aria-label="Конец периода" type="date" value={period.end} onChange={(event) => changeDate('end', event.target.value)} className="h-8 w-[135px] bg-card text-xs" />
              </div>
            ) : <span className="min-w-[110px] text-right text-xs font-medium capitalize text-foreground">{periodText(period)}</span>}
          </div>
        </header>

        <section aria-label="Сводка финансового контроля" className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Договоров в контроле" value={contractsLoaded ? String(contractCount) : 'Загрузка…'} detail={`${closingMonth} · CRM: ${crmContracts.length} · демо: ${periodContracts.length}`} icon={ClipboardList} tone="neutral" onClick={() => openSummary({ tab: 'closings', filter: 'all' })} />
          <MetricCard label="Ожидают документов" value={String(waitingContracts.length)} detail="договоры без закрывающих" icon={FileClock} tone="warning" onClick={() => openSummary({ tab: 'closings', filter: 'documents' })} />
          <MetricCard label="Просрочено оплат" value={money(overdueAmount)} detail={`${overduePayments.length} просроченных платежей`} icon={AlertTriangle} tone="critical" onClick={() => openSummary({ tab: 'closings', filter: 'payment' })} />
          <MetricCard label="Предстоящие выплаты" value={summaryPlansLoading ? 'Загрузка…' : plansFailed ? 'Недоступно' : money(projectedPayouts)} detail={plansFailed ? 'Ошибка загрузки планов CRM' : expensePlans.length ? `${expensePlans.length} · план CRM` : `${largePayouts.length} · прогноз периода`} icon={CalendarClock} tone="info" onClick={() => openSummary({ tab: 'planning', filter: 'payouts' })} />
        </section>

        <section aria-labelledby="finance-attention-title" className="rounded-xl border border-border/80 bg-card p-3 shadow-sm shadow-slate-950/[0.02] sm:p-3.5">
          <div className="mb-2.5 flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-amber-700"><AlertTriangle size={15} /></span><h2 id="finance-attention-title" className="text-sm font-semibold">Требует внимания</h2><span className="text-xs text-muted-foreground">{periodText(period)}</span></div>
          {waitingContracts.length || reviewDocuments.length || overduePayments.length || largePayouts.length ? <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 2xl:grid-cols-4">
            <AttentionItem title="Договоры без документов" detail="закрытие периода" count={String(waitingContracts.length)} icon={FileClock} tone="amber" onClick={() => openSummary({ tab: 'closings', filter: 'documents' })} />
            <AttentionItem title="Просроченные оплаты" detail="требуют контроля" count={String(overduePayments.length)} icon={AlertTriangle} tone="rose" onClick={() => openSummary({ tab: 'closings', filter: 'payment' })} />
            <AttentionItem title="Документы на проверке" detail="реестр 1С" count={String(reviewDocuments.length)} icon={FileSearch} tone="blue" onClick={() => openSummary({ tab: 'documents', filter: 'review' })} />
            <AttentionItem title="Крупные выплаты" detail={expensePlans.length ? 'план CRM' : 'прогноз периода'} count={String(largePayouts.length)} icon={Wallet} tone="amber" onClick={() => openSummary({ tab: 'planning', filter: 'payouts' })} />
          </div> : <EmptyState title="Критичных событий нет" compact icon={CheckCircle2} action={<button type="button" onClick={() => openSummary({ tab: 'closings', filter: 'all' })} className="text-xs font-semibold text-primary hover:underline">Открыть реестр договоров</button>} />}
        </section>

        <Tabs value={tab} onValueChange={(value) => { setTab(value); setSummaryFocus(null); }} className="space-y-3">
          <div className="overflow-x-auto">
            <TabsList className="h-auto min-w-max justify-start rounded-lg border bg-card p-1 shadow-sm shadow-slate-950/[0.02]">
              <TabsTrigger value="payments" className="gap-2 px-3 py-2 text-xs sm:text-sm"><Wallet size={15} />Платежи</TabsTrigger>
              <TabsTrigger value="closings" className="gap-2 px-3 py-2 text-xs sm:text-sm"><ClipboardList size={15} />Договоры и закрытия</TabsTrigger>
              <TabsTrigger value="documents" className="gap-2 px-3 py-2 text-xs sm:text-sm"><FileSearch size={15} />Документы</TabsTrigger>
              <TabsTrigger value="projects" className="px-3 py-2 text-xs sm:text-sm">Финансы проектов</TabsTrigger>
              <TabsTrigger value="planning" className="px-3 py-2 text-xs sm:text-sm">Планирование</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="payments" className="mt-0"><PaymentsTab period={dates} focus={summaryFocus?.tab === 'payments' ? summaryFocus.filter : null} focusRequestId={focusRequestId} onPlansChanged={() => setSummaryRefreshKey((value) => value + 1)} /></TabsContent>
          <TabsContent value="closings" className="mt-0"><ClosingsTab month={closingMonth} onMonthChange={setClosingMonth} monthlyProjects={monthlyProjects} loaded={contractsLoaded} focus={summaryFocus?.tab === 'closings' ? summaryFocus.filter : null} focusRequestId={focusRequestId} /></TabsContent>
          <TabsContent value="documents" className="mt-0"><DocumentsTab period={dates} focus={summaryFocus?.tab === 'documents' ? summaryFocus.filter : null} focusRequestId={focusRequestId} /></TabsContent>
          <TabsContent value="projects" className="mt-0"><ProjectFinanceTab /></TabsContent>
          <TabsContent value="planning" className="mt-0"><PlanningTab focus={summaryFocus?.tab === 'planning' ? summaryFocus.filter : null} focusRequestId={focusRequestId} /></TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
