import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Database, FileText, Wallet } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { currentPeriod, money, monthlyProjectsForClosingMonth } from '@/lib/finance-workspace';
import { demoContracts, demoDocuments, demoPayments } from '@/services/finance-workspace-demo';
import { monthlyApi, subscribeMonthly } from '@/services/monthly-projects';
import type { PeriodMode, PeriodRange } from '@/types/finance-workspace';
import type { MonthlyProject } from '@/types/monthly-project';
import { PaymentsTab } from './PaymentsTab';
import { ClosingsTab } from './ClosingsTab';
import { DocumentsTab } from './DocumentsTab';
import { ProjectFinanceTab } from './ProjectFinanceTab';
import { PlanningTab } from './PlanningTab';

const periodName: Record<PeriodMode, string> = { month: 'Месяц', quarter: 'Квартал', year: 'Год', custom: 'Произвольный период' };
type SummaryFocus = 'closing' | 'overdue' | 'documents' | 'payouts' | null;

function periodText(period: PeriodRange) {
  const format = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
  if (period.mode === 'month') return new Date(`${period.start}T12:00:00`).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
  if (period.mode === 'year') return period.start.slice(0, 4);
  return `${format(period.start)} — ${format(period.end)}`;
}

function SummaryLink({ label, value, hint, onClick, tone = 'text-foreground' }: {
  label: string; value: string; hint: string; onClick: () => void; tone?: string;
}) {
  return (
    <button type="button" onClick={onClick} className="min-w-0 rounded-lg border bg-card px-3 py-2 text-left transition-colors hover:border-primary/40 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <span className="block truncate text-[11px] text-muted-foreground">{label}</span>
      <span className={`mt-0.5 block truncate text-sm font-semibold tabular-nums ${tone}`}>{value}</span>
      <span className="sr-only">{hint}</span>
    </button>
  );
}

export function FinanceWorkspace() {
  const [period, setPeriod] = useState<PeriodRange>(() => currentPeriod());
  const [tab, setTab] = useState('payments');
  const [summaryFocus, setSummaryFocus] = useState<SummaryFocus>(null);
  const [focusRequestId, setFocusRequestId] = useState(0);
  const [monthlyProjects, setMonthlyProjects] = useState<MonthlyProject[]>(() => monthlyApi.list());
  const dates = useMemo(() => period, [period]);
  const calculationMonth = currentPeriod().start.slice(0, 7);
  const monthPayments = demoPayments.filter((payment) => payment.date.startsWith(calculationMonth));
  const monthDocuments = demoDocuments.filter((document) => document.date.startsWith(calculationMonth));
  const [year, monthNumber] = calculationMonth.split('-').map(Number);
  const activeMonthlyProjects = monthlyProjectsForClosingMonth(monthlyProjects, calculationMonth);
  const crmWaitingClosings = activeMonthlyProjects.filter((project) => {
    const cycle = project.cycles.find((item) => item.period_year === year && item.period_month === monthNumber);
    return !cycle?.docs_generated;
  }).length;
  const waitingClosings = demoContracts.filter((contract) => contract.calculationMonth === calculationMonth && ['ready', 'waiting', 'error'].includes(contract.status)).length + crmWaitingClosings;
  const overdueReceipts = monthPayments.filter((payment) => payment.type === 'income' && payment.status === 'overdue');
  const documentsWithErrors = monthDocuments.filter((document) => ['error', 'attention'].includes(document.status)).length;
  const upcomingPayouts = monthPayments.filter((payment) => payment.type === 'expense' && ['scheduled', 'expected'].includes(payment.status));
  const upcomingTotal = upcomingPayouts.reduce((total, payment) => total + payment.amount, 0);

  useEffect(() => {
    let active = true;
    const sync = () => { if (active) setMonthlyProjects(monthlyApi.list()); };
    const unsubscribe = subscribeMonthly(sync);
    void monthlyApi.refresh().then(sync).catch(() => undefined);
    return () => { active = false; unsubscribe(); };
  }, []);

  const changeMode = (mode: PeriodMode) => mode === 'custom' ? setPeriod({ ...period, mode }) : setPeriod(currentPeriod(mode));
  const changeDate = (key: 'start' | 'end', value: string) => setPeriod((current) => ({ ...current, mode: 'custom', [key]: value }));
  const openSummary = (nextTab: string, focus: Exclude<SummaryFocus, null>) => {
    setSummaryFocus(focus);
    setFocusRequestId((current) => current + 1);
    setTab(nextTab);
  };

  return (
    <div className="h-full overflow-auto bg-muted/30 px-3 py-3 sm:px-5 lg:px-6">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-3">
        <header className="flex flex-col justify-between gap-3 border-b pb-3 xl:flex-row xl:items-center">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="rounded-lg bg-primary/10 p-2 text-primary"><Wallet size={18} /></div>
            <h1 className="text-lg font-semibold tracking-tight">Финансы</h1>
            <span role="note" tabIndex={0} aria-label="Демо: в финансовых регистрах показаны тестовые записи" title="В разделе показаны тестовые записи. Финансовые операции не сохраняются и не передаются в 1С." className="cursor-help rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">Демо</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div role="status" tabIndex={0} aria-label="Статус синхронизации: 1С не подключена" className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-card px-2.5 text-[11px] text-muted-foreground" title="Синхронизация не настроена; отображаемые операции — демонстрационные">
              <Database size={13} /><span>1С не подключена</span>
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

        <section aria-label="Сводка за текущий расчётный месяц" className="grid grid-cols-2 gap-2 xl:grid-cols-4">
          <SummaryLink label="Ожидают закрытия" value={String(waitingClosings)} hint="Открыть договоры, требующие закрытия" onClick={() => openSummary('closings', 'closing')} tone={waitingClosings ? 'text-amber-700' : ''} />
          <SummaryLink label="Просроченные поступления" value={overdueReceipts.length ? `${overdueReceipts.length} · ${money(overdueReceipts.reduce((sum, payment) => sum + payment.amount, 0))}` : '0'} hint="Открыть просроченные поступления" onClick={() => openSummary('payments', 'overdue')} tone={overdueReceipts.length ? 'text-red-700' : ''} />
          <SummaryLink label="Документы с ошибками" value={String(documentsWithErrors)} hint="Открыть документы, требующие внимания" onClick={() => openSummary('documents', 'documents')} tone={documentsWithErrors ? 'text-red-700' : ''} />
          <SummaryLink label="Ближайшие выплаты" value={upcomingTotal ? money(upcomingTotal) : '0 ₽'} hint="Открыть ближайшие плановые выплаты" onClick={() => openSummary('payments', 'payouts')} tone={upcomingTotal ? 'text-amber-700' : ''} />
        </section>

        <Tabs value={tab} onValueChange={(value) => { setTab(value); setSummaryFocus(null); }} className="space-y-3">
          <div className="overflow-x-auto">
            <TabsList className="h-auto min-w-max justify-start rounded-lg border bg-card p-1">
              <TabsTrigger value="payments" className="gap-2 px-3 py-2 text-xs sm:text-sm"><Wallet size={15} />Платежи</TabsTrigger>
              <TabsTrigger value="closings" className="gap-2 px-3 py-2 text-xs sm:text-sm"><FileText size={15} />Договоры и закрытия</TabsTrigger>
              <TabsTrigger value="documents" className="gap-2 px-3 py-2 text-xs sm:text-sm"><FileText size={15} />Документы</TabsTrigger>
              <TabsTrigger value="projects" className="px-3 py-2 text-xs sm:text-sm">Финансы проектов</TabsTrigger>
              <TabsTrigger value="planning" className="px-3 py-2 text-xs sm:text-sm">Планирование</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="payments" className="mt-0"><PaymentsTab period={dates} focus={summaryFocus === 'overdue' ? 'overdue' : summaryFocus === 'payouts' ? 'payouts' : null} focusRequestId={focusRequestId} /></TabsContent>
          <TabsContent value="closings" className="mt-0"><ClosingsTab month={calculationMonth} focus={summaryFocus === 'closing'} focusRequestId={focusRequestId} /></TabsContent>
          <TabsContent value="documents" className="mt-0"><DocumentsTab period={dates} focus={summaryFocus === 'documents'} focusRequestId={focusRequestId} /></TabsContent>
          <TabsContent value="projects" className="mt-0"><ProjectFinanceTab /></TabsContent>
          <TabsContent value="planning" className="mt-0"><PlanningTab /></TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
