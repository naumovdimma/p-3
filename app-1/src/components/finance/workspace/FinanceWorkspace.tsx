import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Database, FileText, Wallet } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { currentPeriod, money } from '@/lib/finance-workspace';
import { summarizeDemoPayments } from '@/lib/finance-workspace-demo';
import { demoContracts, demoPayments } from '@/services/finance-workspace-demo';
import { financePlansApi, type FinancePlanRecord } from '@/services/finance-plans';
import { summarizeFinancePlans } from '@/lib/finance-plan-forecast';
import type { PeriodMode, PeriodRange } from '@/types/finance-workspace';
import { PaymentsTab } from './PaymentsTab';
import { ClosingsTab } from './ClosingsTab';
import { DocumentsTab } from './DocumentsTab';
import { ProjectFinanceTab } from './ProjectFinanceTab';
import { PlanningTab } from './PlanningTab';

const periodName: Record<PeriodMode, string> = { month: 'Месяц', quarter: 'Квартал', year: 'Год', custom: 'Произвольный период' };
type SummaryFocus = 'closing' | 'overdue' | 'payouts' | null;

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
      <span className="block truncate text-sm text-muted-foreground">{label}</span>
      <span className={`mt-0.5 block truncate text-lg font-semibold tabular-nums ${tone}`}>{value}</span>
      <span className="sr-only">{hint}</span>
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
  const [summaryPlansUnavailable, setSummaryPlansUnavailable] = useState(false);
  const [summaryPlansLoading, setSummaryPlansLoading] = useState(true);
  const dates = useMemo(() => period, [period]);
  const calculationMonth = currentPeriod().start.slice(0, 7);
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  useEffect(() => {
    let active = true;
    setSummaryPlansLoading(true);
    setSummaryPlansUnavailable(false);
    financePlansApi.list(period.start, period.end).then((plans) => {
      if (active) setSummaryPlans(plans);
    }).catch(() => {
      if (active) setSummaryPlansUnavailable(true);
    }).finally(() => {
      if (active) setSummaryPlansLoading(false);
    });
    return () => { active = false; };
  }, [period.start, period.end, summaryRefreshKey]);

  const planSummary = summarizeFinancePlans(summaryPlans, todayKey);
  const demoSummary = summarizeDemoPayments(demoPayments, period, todayKey);
  const hasActiveCrmPlans = summaryPlans.some((plan) => plan.status === 'planned');
  const showDemoSummary = !summaryPlansLoading && (summaryPlansUnavailable || !hasActiveCrmPlans);
  const visiblePlanSummary = showDemoSummary ? demoSummary : planSummary;

  const changeMode = (mode: PeriodMode) => mode === 'custom' ? setPeriod({ ...period, mode }) : setPeriod(currentPeriod(mode));
  const changeDate = (key: 'start' | 'end', value: string) => setPeriod((current) => ({ ...current, mode: 'custom', [key]: value }));
  const openSummary = (nextTab: string, focus: SummaryFocus) => {
    setSummaryFocus(focus);
    setFocusRequestId((current) => current + 1);
    setTab(nextTab);
  };

  return (
    <div className="h-full overflow-auto bg-muted/30 px-3 py-3 sm:px-5 lg:px-6">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-3">
        <header className="flex flex-col justify-end gap-3 border-b pb-3 xl:flex-row xl:items-center">
          <div className="flex min-w-0 items-center gap-2.5">
            <span role="note" tabIndex={0} aria-label="Демо: в реестрах показана имитация данных 1С" title="Демо-строки показывают пример будущей выгрузки 1С. Интеграция не подключена; это не реальные бухгалтерские данные." className="cursor-help rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">Демо</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div role="status" tabIndex={0} aria-label="Статус синхронизации: 1С не подключена" className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-card px-2.5 text-sm text-muted-foreground" title="Синхронизация не настроена; отображаемые операции — демонстрационные">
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

        <section aria-label="Сводка финансового контроля" className="grid grid-cols-2 gap-2 xl:grid-cols-4">
          <SummaryLink label="Данные о закрытиях из 1С · Демо" value={`${demoContracts.length} договора`} hint="Демонстрационные примеры закрытий; реальные данные 1С не подключены" onClick={() => openSummary('closings', 'closing')} tone="text-emerald-700" />
          <SummaryLink label={showDemoSummary ? 'Ожидаемые поступления · Демо 1С' : 'Ожидаемые поступления · CRM'} value={summaryPlansLoading ? 'Загрузка…' : money(visiblePlanSummary.expectedReceipts)} hint={showDemoSummary ? 'Пример по демонстрационным платежам, не сохранённый план CRM' : 'Открыть плановые поступления CRM'} onClick={() => openSummary('payments', null)} tone="text-emerald-700" />
          <SummaryLink label={showDemoSummary ? 'Просроченные планы · Демо 1С' : 'Просроченные планы CRM'} value={summaryPlansLoading ? 'Загрузка…' : String(visiblePlanSummary.overduePlans)} hint={showDemoSummary ? `Демонстрационные просроченные поступления: ${money(visiblePlanSummary.overdueReceipts)}` : `Открыть просроченные планы CRM; просроченная сумма поступлений — ${money(visiblePlanSummary.overdueReceipts)}`} onClick={() => openSummary('payments', showDemoSummary ? null : 'overdue')} tone={visiblePlanSummary.overduePlans ? 'text-red-700' : ''} />
          <SummaryLink label={showDemoSummary ? 'Предстоящие выплаты · Демо 1С' : 'Предстоящие выплаты · CRM'} value={summaryPlansLoading ? 'Загрузка…' : money(visiblePlanSummary.plannedPayouts)} hint={showDemoSummary ? 'Пример по демонстрационным платежам, не сохранённый план CRM' : 'Открыть плановые выплаты CRM'} onClick={() => openSummary('payments', showDemoSummary ? null : 'payouts')} tone={visiblePlanSummary.plannedPayouts ? 'text-amber-700' : ''} />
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
          <TabsContent value="payments" className="mt-0"><PaymentsTab period={dates} focus={summaryFocus === 'overdue' ? 'overdue' : summaryFocus === 'payouts' ? 'payouts' : null} focusRequestId={focusRequestId} onPlansChanged={() => setSummaryRefreshKey((value) => value + 1)} /></TabsContent>
          <TabsContent value="closings" className="mt-0"><ClosingsTab month={calculationMonth} focus={summaryFocus === 'closing'} focusRequestId={focusRequestId} /></TabsContent>
          <TabsContent value="documents" className="mt-0"><DocumentsTab period={dates} /></TabsContent>
          <TabsContent value="projects" className="mt-0"><ProjectFinanceTab /></TabsContent>
          <TabsContent value="planning" className="mt-0"><PlanningTab /></TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
