import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, List, PanelsTopLeft } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { demoOpeningBalance, demoPlanningEvents } from '@/services/finance-workspace-demo';
import { financePlansApi, type FinancePlanRecord } from '@/services/finance-plans';
import { buildKnownPlanFlows } from '@/lib/finance-plan-forecast';
import { buildDemoPlanningFlows, summarizeDemoPlanningEvents } from '@/lib/finance-workspace-demo';
import { money, shortMoney, shortDate } from '@/lib/finance-workspace';
import type { PlanningEvent } from '@/types/finance-workspace';
import { EmptyState, SectionTitle, StatStrip, StatusPill } from './WorkspacePrimitives';

type ViewMode = 'calendar' | 'table';
type CalendarScale = 'week' | 'month';
type PlanDirectionFilter = 'all' | 'income' | 'expense';

function dateKey(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function dayLabel(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' });
}

function sumPlans(plans: FinancePlanRecord[], direction: FinancePlanRecord['direction']) {
  return plans.filter((plan) => plan.direction === direction).reduce((sum, plan) => sum + plan.amount, 0);
}

export function PlanningTab() {
  const today = new Date();
  const todayKey = dateKey(today.getFullYear(), today.getMonth(), today.getDate());
  const [displayedMonth, setDisplayedMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [view, setView] = useState<ViewMode>('calendar');
  const [calendarScale, setCalendarScale] = useState<CalendarScale>('week');
  const [tableFilter, setTableFilter] = useState<PlanDirectionFilter>('all');
  const [riskExpanded, setRiskExpanded] = useState(false);
  const [crmPlans, setCrmPlans] = useState<FinancePlanRecord[]>([]);
  const [crmPlansUnavailable, setCrmPlansUnavailable] = useState(false);
  const [plansLoading, setPlansLoading] = useState(true);

  const monthRange = useMemo(() => ({
    start: dateKey(displayedMonth.getFullYear(), displayedMonth.getMonth(), 1),
    end: dateKey(displayedMonth.getFullYear(), displayedMonth.getMonth(), new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() + 1, 0).getDate()),
  }), [displayedMonth]);

  useEffect(() => {
    let active = true;
    setCrmPlansUnavailable(false);
    setCrmPlans([]);
    setPlansLoading(true);
    financePlansApi.list(monthRange.start, monthRange.end).then((plans) => {
      if (active) setCrmPlans(plans.filter((plan) => plan.status === 'planned'));
    }).catch(() => {
      if (active) setCrmPlansUnavailable(true);
    }).finally(() => {
      if (active) setPlansLoading(false);
    });
    return () => { active = false; };
  }, [monthRange]);

  const plansByDate = useMemo(() => crmPlans.reduce<Record<string, FinancePlanRecord[]>>((result, plan) => {
    (result[plan.plannedDate] ??= []).push(plan);
    return result;
  }, {}), [crmPlans]);
  const selectedPlans = plansByDate[selectedDate] ?? [];
  const selectedDemoEvents = demoPlanningEvents.filter((event) => event.date === selectedDate);
  const demoEventsByDate = useMemo(() => demoPlanningEvents.reduce<Record<string, PlanningEvent[]>>((result, event) => {
    (result[event.date] ??= []).push(event);
    return result;
  }, {}), []);
  const futurePlans = useMemo(() => crmPlans.filter((plan) => plan.plannedDate >= todayKey), [crmPlans, todayKey]);
  const demoFallbackActive = !plansLoading && (crmPlansUnavailable || crmPlans.length === 0);
  const demoMonthTotals = summarizeDemoPlanningEvents(demoPlanningEvents, monthRange.start, monthRange.end);
  const chartFromDate = monthRange.start > todayKey ? monthRange.start : todayKey;
  const flowPoints = useMemo(() => demoFallbackActive
    ? buildDemoPlanningFlows(demoPlanningEvents, chartFromDate, monthRange.end)
    : buildKnownPlanFlows(futurePlans, todayKey),
  [demoFallbackActive, chartFromDate, monthRange.end, futurePlans, todayKey]);
  const chartData = useMemo(() => flowPoints.map((point) => ({
    ...point,
    day: new Date(`${point.date}T12:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }),
    positiveChange: Math.max(0, point.cumulativeNetChange),
    negativeChange: Math.min(0, point.cumulativeNetChange),
  })), [flowPoints]);
  const pressurePoint = demoFallbackActive ? undefined : chartData.find((point) => point.cumulativeNetChange < 0);
  const affectedPlans = pressurePoint ? futurePlans.filter((plan) => plan.plannedDate <= pressurePoint.date) : [];
  const incomingPlans = affectedPlans.filter((plan) => plan.direction === 'income');
  const outgoingPlans = affectedPlans.filter((plan) => plan.direction === 'expense');
  const summaryIncome = demoFallbackActive ? demoMonthTotals.income : sumPlans(crmPlans, 'income');
  const summaryExpense = demoFallbackActive ? demoMonthTotals.expense : sumPlans(crmPlans, 'expense');
  const demoForecastBalance = demoOpeningBalance + demoMonthTotals.income - demoMonthTotals.expense;
  const monthName = displayedMonth.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
  const selectedDateObject = new Date(`${selectedDate}T12:00:00`);
  const weekStart = new Date(selectedDateObject);
  weekStart.setDate(selectedDateObject.getDate() - ((selectedDateObject.getDay() + 6) % 7));
  const weekDates = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(weekStart);
    day.setDate(weekStart.getDate() + index);
    return dateKey(day.getFullYear(), day.getMonth(), day.getDate());
  });
  const monthStart = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth(), 1);
  const monthDays = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() + 1, 0).getDate();
  const monthOffset = (monthStart.getDay() + 6) % 7;
  const calendarCells = Array.from({ length: Math.ceil((monthOffset + monthDays) / 7) * 7 }, (_, index) => {
    const day = index - monthOffset + 1;
    return day >= 1 && day <= monthDays ? dateKey(displayedMonth.getFullYear(), displayedMonth.getMonth(), day) : null;
  });
  const visibleDays = calendarScale === 'week' ? weekDates : calendarCells;
  const filteredPlans = crmPlans.filter((plan) => tableFilter === 'all' || plan.direction === tableFilter)
    .sort((a, b) => a.plannedDate.localeCompare(b.plannedDate));
  const visibleDemoEvents = demoPlanningEvents.filter((event) => event.date >= monthRange.start && event.date <= monthRange.end
    && (tableFilter === 'all' || (tableFilter === 'income' ? event.direction === 'in' : event.direction === 'out')));

  const selectPlanDate = (date: string) => {
    const parsed = new Date(`${date}T12:00:00`);
    setDisplayedMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
    setSelectedDate(date);
    setCalendarScale('week');
    setView('calendar');
  };

  const shiftCalendar = (by: number) => {
    if (calendarScale === 'week') {
      const next = new Date(selectedDateObject);
      next.setDate(next.getDate() + by * 7);
      setSelectedDate(dateKey(next.getFullYear(), next.getMonth(), next.getDate()));
      setDisplayedMonth(new Date(next.getFullYear(), next.getMonth(), 1));
      return;
    }
    const next = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() + by, 1);
    setDisplayedMonth(next);
    setSelectedDate(dateKey(next.getFullYear(), next.getMonth(), 1));
  };

  return (
    <div className="space-y-3">
      <Card className="p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <SectionTitle title="Платёжный календарь" />
            <p className="mt-1 text-xs text-muted-foreground">Планы CRM показаны отдельно; фактические операции из 1С пока недоступны.</p>
          </div>
          <div className="flex gap-1 rounded-md border bg-muted/40 p-1">
            <Button variant={view === 'calendar' ? 'secondary' : 'ghost'} size="sm" className="h-8 gap-1.5 text-xs" onClick={() => setView('calendar')}><PanelsTopLeft size={14} />Календарь</Button>
            <Button variant={view === 'table' ? 'secondary' : 'ghost'} size="sm" className="h-8 gap-1.5 text-xs" onClick={() => setView('table')}><List size={14} />Таблица</Button>
          </div>
        </div>

        <StatStrip items={[
          { label: demoFallbackActive ? 'Начальный остаток · Демо 1С' : 'Начальный остаток', value: demoFallbackActive ? money(demoOpeningBalance) : 'Нет данных' },
          { label: demoFallbackActive ? 'Поступления · Демо 1С' : 'Поступления по планам CRM', value: money(summaryIncome), tone: 'green' },
          { label: demoFallbackActive ? 'Выплаты · Демо 1С' : 'Выплаты по планам CRM', value: money(summaryExpense), tone: 'amber' },
          { label: demoFallbackActive ? 'Остаток · Демо 1С' : 'Прогноз остатка', value: demoFallbackActive ? money(demoForecastBalance) : 'Не рассчитывается' },
        ]} />
        <p className="mt-2 text-xs text-muted-foreground">{demoFallbackActive
          ? 'Показан вымышленный сценарий 1С для примера интерфейса. Эти суммы не получены из интеграции, не меняют CRM и не подтверждают реальный остаток или кассовый разрыв.'
          : 'Без начального остатка и фактических данных нельзя подтвердить кассовый разрыв. График ниже показывает только изменение по будущим планам CRM, а не остаток на счёте.'}</p>

        {view === 'calendar' ? <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(280px,0.8fr)]">
          <div className="rounded-lg border bg-background p-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <Button aria-label={calendarScale === 'week' ? 'Предыдущая неделя' : 'Предыдущий месяц'} variant="ghost" size="icon" className="h-8 w-8" onClick={() => shiftCalendar(-1)}><ChevronLeft size={17} /></Button>
                <h3 className="min-w-[150px] text-center text-sm font-semibold capitalize">{calendarScale === 'month' ? monthName : `${dayLabel(weekDates[0])} — ${dayLabel(weekDates[6])}`}</h3>
                <Button aria-label={calendarScale === 'week' ? 'Следующая неделя' : 'Следующий месяц'} variant="ghost" size="icon" className="h-8 w-8" onClick={() => shiftCalendar(1)}><ChevronRight size={17} /></Button>
              </div>
              <div className="flex gap-1"><Button variant={calendarScale === 'week' ? 'secondary' : 'ghost'} size="sm" className="h-7 px-2 text-xs" onClick={() => setCalendarScale('week')}>Неделя</Button><Button variant={calendarScale === 'month' ? 'secondary' : 'ghost'} size="sm" className="h-7 px-2 text-xs" onClick={() => setCalendarScale('month')}>Месяц</Button></div>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">{['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((day) => <div key={day} className="py-1">{day}</div>)}</div>
            <div className="grid grid-cols-7 gap-1">
              {visibleDays.map((key, index) => {
                if (key === null) return <div key={`empty-${index}`} className="min-h-14 rounded-md bg-muted/20" />;
                const plans = plansByDate[key] ?? [];
                const demoEvents = demoEventsByDate[key] ?? [];
                const income = sumPlans(plans, 'income');
                const expense = sumPlans(plans, 'expense');
                const hasPressure = expense > income;
                const isSelected = key === selectedDate;
                return <button key={key} type="button" aria-pressed={isSelected} aria-label={`${dayLabel(key)}: плановые поступления ${money(income)}, выплат ${money(expense)}, демонстрационных операций 1С ${demoEvents.length}${hasPressure ? ', выплаты выше поступлений, остаток неизвестен' : ''}`} onClick={() => setSelectedDate(key)} className={`relative min-h-14 rounded-md border p-1 text-left transition-colors sm:min-h-[66px] ${isSelected ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'hover:bg-muted/40'} ${plans.length || demoEvents.length ? 'bg-card' : 'border-transparent bg-muted/20'}`}>
                  <span className="text-xs font-medium">{Number(key.slice(-2))}{calendarScale === 'week' && <span className="ml-1 text-xs text-muted-foreground">{new Date(`${key}T12:00:00`).toLocaleDateString('ru-RU', { month: 'short' })}</span>}</span>
                  {hasPressure && <span title="Плановый отток за день больше притока; остаток неизвестен" className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-600" />}
                  {income > 0 && <span className="mt-1 block truncate text-xs font-medium text-violet-700">CRM +{shortMoney(income)}</span>}
                  {expense > 0 && <span className="block truncate text-xs font-medium text-violet-700">CRM −{shortMoney(expense)}</span>}
                  {demoEvents.length > 0 && <span className="block truncate text-xs font-medium text-sky-700">1С · демо {demoEvents.length}</span>}
                </button>;
              })}
            </div>
            <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-violet-600" />Планы CRM</span><span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-sky-600" />Операции 1С · демо</span></div>
          </div>
          <div className="rounded-lg border bg-background p-3">
            <h3 className="text-sm font-semibold">Движение средств · {dayLabel(selectedDate)}</h3>
            <p className="mt-1 text-xs text-muted-foreground">Примеры 1С вымышлены и служат для просмотра интерфейса.</p>
            <div className="mt-3 space-y-2">{plansLoading ? <p className="text-xs text-muted-foreground">Загружаем планы CRM…</p> : crmPlansUnavailable ? <p className="text-xs text-muted-foreground">Планы CRM сейчас недоступны; примеры 1С ниже помечены «Демо».</p> : selectedPlans.length ? selectedPlans.map((plan) => <FinancePlanEventCard key={plan.id} plan={plan} onClick={() => selectPlanDate(plan.plannedDate)} />) : <p className="text-xs text-muted-foreground">Планов CRM на эту дату нет.</p>}</div>
            <div className="mt-3 space-y-2">{selectedDemoEvents.length ? selectedDemoEvents.map((event) => <DemoPlanningEventCard key={event.id} event={event} />) : <p className="text-xs text-muted-foreground">Демо-операций 1С на эту дату нет.</p>}</div>
          </div>
        </div> : <div className="mt-3 space-y-3">
          <Select value={tableFilter} onValueChange={(value) => setTableFilter(value as PlanDirectionFilter)}><SelectTrigger aria-label="Направление плановой операции" className="h-8 w-[190px] text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Все операции</SelectItem><SelectItem value="income">Поступления</SelectItem><SelectItem value="expense">Выплаты</SelectItem></SelectContent></Select>
          {filteredPlans.length || visibleDemoEvents.length ? <>
              <div className="hidden overflow-hidden rounded-lg border md:block"><table className="w-full table-fixed text-left text-sm"><thead className="bg-muted/60"><tr><th className="w-[110px] px-3 py-2.5 font-medium text-muted-foreground">Дата</th><th className="w-[150px] px-3 py-2.5 font-medium text-muted-foreground">Тип операции</th><th className="w-[23%] px-3 py-2.5 font-medium text-muted-foreground">Контрагент</th><th className="px-3 py-2.5 font-medium text-muted-foreground">Проект / договор</th><th className="w-[150px] px-3 py-2.5 text-right font-medium text-muted-foreground">Сумма</th></tr></thead><tbody>
            {filteredPlans.map((plan) => <tr key={plan.id} className="h-12 border-t hover:bg-muted/30"><td className="whitespace-nowrap px-3 py-2.5">{shortDate(plan.plannedDate)}</td><td className="px-3 py-2.5"><StatusPill tone="border-violet-200 bg-violet-50 text-violet-700">{plan.direction === 'income' ? 'Поступление · план' : 'Выплата · план'}</StatusPill></td><td className="truncate px-3 py-2.5">{plan.counterparty}</td><td className="truncate px-3 py-2.5">{plan.projectName}<span className="block truncate text-xs text-muted-foreground">{plan.contractNo || 'Договор не указан'}</span></td><td className={`whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums ${plan.direction === 'income' ? 'text-emerald-700' : 'text-red-700'}`}>{plan.direction === 'income' ? '+' : '−'}{money(plan.amount)}</td></tr>)}
            {visibleDemoEvents.map((event) => <tr key={event.id} className="h-12 border-t bg-sky-50/30 hover:bg-sky-50/60"><td className="whitespace-nowrap px-3 py-2.5">{shortDate(event.date)}</td><td className="px-3 py-2.5"><StatusPill tone="border-sky-200 bg-sky-50 text-sky-800">{event.kind} · Демо 1С</StatusPill></td><td className="truncate px-3 py-2.5">{event.counterparty}</td><td className="truncate px-3 py-2.5">{event.projectName}<span className="block truncate text-xs text-muted-foreground">{event.contractNo}</span></td><td className={`whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums ${event.direction === 'in' ? 'text-emerald-700' : 'text-red-700'}`}>{event.direction === 'in' ? '+' : '−'}{money(event.amount)}</td></tr>)}
          </tbody></table></div>
          {crmPlansUnavailable && <p className="text-xs text-muted-foreground">Планы CRM недоступны; строки с пометкой «Демо» — условная выгрузка 1С.</p>}
          <div className="space-y-2 md:hidden">{filteredPlans.map((plan) => <FinancePlanEventCard key={plan.id} plan={plan} onClick={() => selectPlanDate(plan.plannedDate)} />)}{visibleDemoEvents.map((event) => <DemoPlanningEventCard key={event.id} event={event} />)}</div>
            </> : <EmptyState title="Операций за этот месяц нет">Создайте план CRM или выберите другой месяц.</EmptyState>}
        </div>}
      </Card>

      <Card className="p-3 sm:p-4">
        <div className="mb-2"><SectionTitle title={demoFallbackActive ? 'Демо-движение средств · 1С' : 'Движение по известным планам'} /><p className="mt-1 text-xs text-muted-foreground">{demoFallbackActive ? 'Пример изменения по вымышленным операциям, не банковский остаток и не реальные данные 1С.' : 'Накопленный чистый поток будущих планов CRM относительно нуля, не банковский остаток.'}</p></div>
        {chartData.length ? <div className="h-[190px] w-full">
          <ResponsiveContainer width="100%" height="100%"><LineChart data={chartData} margin={{ top: 8, right: 12, left: 8, bottom: 2 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="day" tick={{ fontSize: 10 }} /><YAxis width={66} tickFormatter={(value) => shortMoney(Number(value))} tick={{ fontSize: 10 }} />
            <Tooltip content={({ active, payload }) => {
              const point = payload?.[0]?.payload;
              if (!active || !point) return null;
              return <div className="rounded-md border bg-background p-2.5 text-xs shadow-md"><p className="font-semibold">{shortDate(point.date)}</p><p className={point.cumulativeNetChange < 0 ? 'mt-1 font-medium text-red-700' : 'mt-1 font-medium text-emerald-700'}>{demoFallbackActive ? 'Изменение · демо:' : 'Изменение по планам:'} {money(point.cumulativeNetChange)}</p><p className="text-emerald-700">Поступления: {money(point.income)}</p><p className="text-red-700">Выплаты: {money(point.expense)}</p></div>;
        }} />
            <ReferenceLine y={0} stroke="#64748b" strokeDasharray="4 4" />
            <Line type="monotone" dataKey="positiveChange" name={demoFallbackActive ? 'Чистое изменение · демо 1С' : 'Чистое изменение по планам'} stroke="#12805c" strokeWidth={2} dot={{ r: 2 }} connectNulls />
            <Line type="monotone" dataKey="negativeChange" name={demoFallbackActive ? 'Чистое изменение · демо 1С' : 'Чистое изменение по планам'} stroke="#dc2626" strokeWidth={2} dot={{ r: 3 }} connectNulls />
          </LineChart></ResponsiveContainer>
        </div> : <div className="flex h-[120px] items-center justify-center rounded-lg border border-dashed text-center text-xs text-muted-foreground">{plansLoading ? 'Загружаем планы CRM…' : 'Нет операций для отображения в выбранном периоде.'}</div>}
        {demoFallbackActive ? <p className="mt-2 rounded-lg border border-sky-200 bg-sky-50/50 p-3 text-xs text-sky-900">Начальный остаток и движение здесь — только моковый сценарий для просмотра интерфейса. Они не заменяют фактические данные 1С.</p> : crmPlansUnavailable ? <p className="mt-2 text-xs text-muted-foreground">Начальный остаток и состояние фактических операций из 1С неизвестны; расчёт остатка и кассового разрыва отключён.</p> : pressurePoint ? <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-start gap-2"><AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-700" /><div><h3 className="text-xs font-semibold text-amber-900">Плановый отток выше поступлений</h3><p className="mt-0.5 text-xs text-amber-900">К {shortDate(pressurePoint.date)} чистое изменение по планам составляет {money(pressurePoint.cumulativeNetChange)}. Это не подтверждение кассового разрыва: начальный остаток и факт неизвестны.</p></div></div><Button variant="ghost" size="sm" className="h-7 gap-1 text-xs text-amber-900" aria-expanded={riskExpanded} onClick={() => setRiskExpanded((open) => !open)}>{riskExpanded ? 'Скрыть операции' : 'Разобрать планы'}<ChevronDown size={14} className={riskExpanded ? 'rotate-180 transition-transform' : 'transition-transform'} /></Button></div>
          {riskExpanded && <div className="mt-3 grid gap-2 border-t border-amber-200 pt-3 md:grid-cols-2"><PlanRiskList title="Плановые выплаты до даты" rows={outgoingPlans} onSelect={selectPlanDate} /><PlanRiskList title="Плановые поступления до даты" rows={incomingPlans} onSelect={selectPlanDate} /></div>}
        </div> : <div className="mt-2 rounded-lg border bg-muted/20 p-3 text-xs text-muted-foreground">{plansLoading ? 'Загружаем данные для оценки плановых потоков…' : crmPlans.length ? 'Среди будущих CRM-планов нет периода с накопленным чистым оттоком; без начального остатка кассовый разрыв всё равно не оценивается.' : 'Нет данных CRM-планов для прогноза. Фактические операции из 1С не получены.'}</div>}
      </Card>

    </div>
  );
}

function FinancePlanEventCard({ plan, onClick }: { plan: FinancePlanRecord; onClick: () => void }) {
  const income = plan.direction === 'income';
  return <button type="button" onClick={onClick} className="w-full rounded-md border border-violet-200 bg-violet-50/40 p-2.5 text-left transition-colors hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
    <span className="flex items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate text-xs font-medium">{plan.counterparty}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{plan.purpose} · {plan.projectName}</span><span className="block truncate text-xs text-muted-foreground">{plan.contractNo || 'Договор не указан'}</span></span><span className="shrink-0 text-right"><StatusPill tone="border-violet-200 bg-violet-50 text-violet-700">План CRM</StatusPill><span className={`mt-1 block text-xs font-semibold ${income ? 'text-emerald-700' : 'text-red-700'}`}>{income ? '+' : '−'}{money(plan.amount)}</span><span className="block text-xs text-muted-foreground">{shortDate(plan.plannedDate)}</span></span></span>
  </button>;
}

function PlanRiskList({ title, rows, onSelect }: { title: string; rows: FinancePlanRecord[]; onSelect: (date: string) => void }) {
  return <div className="rounded-md border border-amber-200/70 bg-white/70 p-2.5"><p className="text-xs font-semibold text-amber-950">{title}</p>{rows.length ? <ul className="mt-2 space-y-1.5">{rows.map((plan) => <li key={plan.id}><button type="button" onClick={() => onSelect(plan.plannedDate)} className="flex w-full justify-between gap-2 text-left text-xs text-amber-950 hover:underline"><span className="min-w-0 truncate">{plan.counterparty} · {plan.purpose}</span><b className="shrink-0">{plan.direction === 'income' ? '+' : '−'}{money(plan.amount)}</b></button></li>)}</ul> : <p className="mt-2 text-xs text-muted-foreground">Нет затронутых планов.</p>}</div>;
}

function DemoPlanningEventCard({ event }: { event: PlanningEvent }) {
  return <div className="rounded-md border border-sky-200 bg-sky-50/30 p-2.5"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-medium">{event.title}</p><p className="mt-0.5 truncate text-xs text-muted-foreground">{event.counterparty} · {event.projectName}</p><p className="truncate text-xs text-muted-foreground">{event.contractNo}</p></div><div className="shrink-0 text-right"><StatusPill tone="border-sky-200 bg-sky-50 text-sky-800">{event.kind} · Демо 1С</StatusPill><p className={`mt-1 text-xs font-semibold ${event.direction === 'in' ? 'text-emerald-700' : 'text-red-700'}`}>{event.direction === 'in' ? '+' : '−'}{money(event.amount)}</p><p className="text-xs text-muted-foreground">{shortDate(event.date)}</p></div></div></div>;
}
