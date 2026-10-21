import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, List, PanelsTopLeft } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { demoOpeningBalance, demoPlanningEvents } from '@/services/finance-workspace-demo';
import { financePlansApi, type FinancePlanRecord } from '@/services/finance-plans';
import { money, shortMoney, shortDate } from '@/lib/finance-workspace';
import type { PlanningEvent } from '@/types/finance-workspace';
import { EmptyState, SectionTitle, StatusPill } from './WorkspacePrimitives';

type ViewMode = 'calendar' | 'table';
type CalendarScale = 'week' | 'month';

function dateKey(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function dayLabel(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function PlanningTab() {
  const today = new Date();
  const [displayedMonth, setDisplayedMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState(dateKey(today.getFullYear(), today.getMonth(), today.getDate()));
  const [view, setView] = useState<ViewMode>('calendar');
  const [calendarScale, setCalendarScale] = useState<CalendarScale>('week');
  const [tableFilter, setTableFilter] = useState('all');
  const [riskExpanded, setRiskExpanded] = useState(false);
  const [crmPlans, setCrmPlans] = useState<FinancePlanRecord[]>([]);
  const [crmPlansUnavailable, setCrmPlansUnavailable] = useState(false);
  const monthRange = useMemo(() => ({
    start: dateKey(displayedMonth.getFullYear(), displayedMonth.getMonth(), 1),
    end: dateKey(displayedMonth.getFullYear(), displayedMonth.getMonth(), new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() + 1, 0).getDate()),
  }), [displayedMonth]);

  useEffect(() => {
    let active = true;
    setCrmPlansUnavailable(false);
    financePlansApi.list(monthRange.start, monthRange.end).then((plans) => {
      if (active) setCrmPlans(plans.filter((plan) => plan.status === 'planned'));
    }).catch(() => {
      if (active) setCrmPlansUnavailable(true);
    });
    return () => { active = false; };
  }, [monthRange]);

  const eventsByDate = useMemo(() => demoPlanningEvents.reduce<Record<string, PlanningEvent[]>>((result, event) => {
    (result[event.date] ??= []).push(event);
    return result;
  }, {}), []);

  const forecast = useMemo(() => {
    let balance = demoOpeningBalance;
    const byDate = [...new Set(demoPlanningEvents.map((event) => event.date))].sort();
    return byDate.map((date) => {
      const dayEvents = demoPlanningEvents.filter((event) => event.date === date);
      const income = dayEvents.filter((event) => event.direction === 'in').reduce((sum, event) => sum + event.amount, 0);
      const expense = dayEvents.filter((event) => event.direction === 'out').reduce((sum, event) => sum + event.amount, 0);
      balance += income - expense;
      return {
        date,
        day: new Date(`${date}T12:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }),
        balance,
        positive: Math.max(0, balance),
        negative: Math.min(0, balance),
        income,
        expense,
      };
    });
  }, []);

  const selectedEvents = eventsByDate[selectedDate] ?? [];
  const selectedCrmPlans = crmPlans.filter((plan) => plan.plannedDate === selectedDate);
  const crmPlansByDate = useMemo(() => crmPlans.reduce<Record<string, FinancePlanRecord[]>>((result, plan) => {
    (result[plan.plannedDate] ??= []).push(plan);
    return result;
  }, {}), [crmPlans]);
  const forecastByDate = new Map(forecast.map((point) => [point.date, point]));
  const negativePoint = forecast.find((point) => point.balance < 0);
  const maximumDeficit = Math.max(0, ...forecast.map((point) => -point.balance));
  const affectedEvents = negativePoint ? demoPlanningEvents.filter((event) => event.date <= negativePoint.date) : [];
  const expectedReceipts = affectedEvents.filter((event) => event.direction === 'in');
  const negativePayments = affectedEvents.filter((event) => event.direction === 'out');
  const monthStart = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth(), 1);
  const monthDays = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() + 1, 0).getDate();
  const calendarCells = Array.from({ length: Math.ceil(((monthStart.getDay() + 6) % 7 + monthDays) / 7) * 7 }, (_, index) => {
    const offset = (monthStart.getDay() + 6) % 7;
    const day = index - offset + 1;
    return day >= 1 && day <= monthDays ? day : null;
  });
  const monthName = displayedMonth.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
  const selectedDateObject = new Date(`${selectedDate}T12:00:00`);
  const weekStart = new Date(selectedDateObject);
  weekStart.setDate(selectedDateObject.getDate() - ((selectedDateObject.getDay() + 6) % 7));
  const weekDates = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(weekStart);
    day.setDate(weekStart.getDate() + index);
    return dateKey(day.getFullYear(), day.getMonth(), day.getDate());
  });
  const visibleDays = calendarScale === 'week' ? weekDates : calendarCells.map((day) => day === null ? null : dateKey(displayedMonth.getFullYear(), displayedMonth.getMonth(), day));
  const allRows = [...demoPlanningEvents].sort((a, b) => a.date.localeCompare(b.date)).filter((event) => tableFilter === 'all' || event.kind === tableFilter);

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
          <div><SectionTitle title="Платёжный календарь" /><p className="mt-1 text-xs text-muted-foreground">Поступления, выплаты и риски · данные сценария помечены как демо</p></div>
          <div className="flex gap-1 rounded-md border bg-muted/40 p-1">
            <Button variant={view === 'calendar' ? 'secondary' : 'ghost'} size="sm" className="h-8 gap-1.5 text-xs" onClick={() => setView('calendar')}><PanelsTopLeft size={14} />Календарь</Button>
            <Button variant={view === 'table' ? 'secondary' : 'ghost'} size="sm" className="h-8 gap-1.5 text-xs" onClick={() => setView('table')}><List size={14} />Таблица</Button>
          </div>
        </div>

        {view === 'calendar' ? <div className="grid gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(280px,0.8fr)]">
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
                const day = Number(key.slice(-2));
                const events = eventsByDate[key] ?? [];
                const plans = crmPlansByDate[key] ?? [];
                const income = events.filter((event) => event.direction === 'in').reduce((sum, event) => sum + event.amount, 0);
                const expense = events.filter((event) => event.direction === 'out').reduce((sum, event) => sum + event.amount, 0);
                const plannedIncome = plans.filter((plan) => plan.direction === 'income').reduce((sum, plan) => sum + plan.amount, 0);
                const plannedExpense = plans.filter((plan) => plan.direction === 'expense').reduce((sum, plan) => sum + plan.amount, 0);
                const point = forecastByDate.get(key);
                const isSelected = key === selectedDate;
                return <button key={key} type="button" aria-pressed={isSelected} aria-label={`${dayLabel(key)}: поступления ${money(income)}, выплаты ${money(expense)}${point?.balance !== undefined && point.balance < 0 ? ', риск отрицательного остатка' : ''}`} onClick={() => setSelectedDate(key)} className={`relative min-h-14 rounded-md border p-1 text-left transition-colors sm:min-h-[66px] ${isSelected ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'hover:bg-muted/40'} ${events.length ? 'bg-card' : 'border-transparent bg-muted/20'}`}>
                  <span className="text-xs font-medium">{day}{calendarScale === 'week' && <span className="ml-1 text-xs text-muted-foreground">{new Date(`${key}T12:00:00`).toLocaleDateString('ru-RU', { month: 'short' })}</span>}</span>
                  {point?.balance !== undefined && point.balance < 0 && <span title="Прогнозируется дефицит" className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-red-600" />}
                  {income > 0 && <span className="mt-1 block truncate text-xs font-medium text-emerald-700">Демо +{shortMoney(income)}</span>}
                  {expense > 0 && <span className="block truncate text-xs font-medium text-red-700">Демо −{shortMoney(expense)}</span>}
                  {plannedIncome > 0 && <span className="block truncate text-xs font-medium text-violet-700">CRM +{shortMoney(plannedIncome)}</span>}
                  {plannedExpense > 0 && <span className="block truncate text-xs font-medium text-violet-700">CRM −{shortMoney(plannedExpense)}</span>}
                </button>;
              })}
            </div>
            <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-emerald-600" />Поступления</span><span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-red-600" />Выплаты / дефицит</span></div>
          </div>
          <div className="rounded-lg border bg-background p-3">
            <h3 className="text-sm font-semibold">Операции · {dayLabel(selectedDate)}</h3><p className="mt-1 text-xs text-muted-foreground">Планы CRM и демонстрационные примеры показаны отдельно; фактических данных 1С нет.</p>
            <div className="mt-3 space-y-2"><p className="text-xs font-semibold text-muted-foreground">Планы CRM · не фактическая оплата</p>{selectedCrmPlans.length ? selectedCrmPlans.map((plan) => <FinancePlanEventCard key={plan.id} plan={plan} />) : crmPlansUnavailable ? <p className="text-xs text-muted-foreground">Планы CRM сейчас недоступны.</p> : <p className="text-xs text-muted-foreground">Сохранённых планов на эту дату нет.</p>}</div>
            <div className="mt-4 space-y-2 border-t pt-3"><p className="text-xs font-semibold text-muted-foreground">Демонстрационный сценарий</p>{selectedEvents.length ? selectedEvents.map((event) => <PlanningEventCard key={event.id} event={event} />) : <p className="text-xs text-muted-foreground">Примерных операций на эту дату нет.</p>}</div>
          </div>
        </div> : <div className="space-y-3">
          <Select value={tableFilter} onValueChange={setTableFilter}><SelectTrigger aria-label="Тип операции" className="h-8 w-[190px] text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Все операции</SelectItem>{['Поступление', 'Выплата', 'Налог', 'Закупка', 'Просрочка'].map((kind) => <SelectItem key={kind} value={kind}>{kind}</SelectItem>)}</SelectContent></Select>
          <div className="hidden overflow-hidden rounded-lg border md:block"><table className="w-full table-fixed text-left text-sm"><thead className="bg-muted/60"><tr><th className="w-[110px] px-3 py-2.5 font-medium text-muted-foreground">Дата</th><th className="w-[120px] px-3 py-2.5 font-medium text-muted-foreground">Тип</th><th className="w-[23%] px-3 py-2.5 font-medium text-muted-foreground">Контрагент</th><th className="px-3 py-2.5 font-medium text-muted-foreground">Проект / договор</th><th className="w-[150px] px-3 py-2.5 text-right font-medium text-muted-foreground">Сумма</th></tr></thead><tbody>{allRows.map((event) => <tr key={event.id} className="h-12 border-t hover:bg-muted/30"><td className="whitespace-nowrap px-3 py-2.5">{shortDate(event.date)}</td><td className="px-3 py-2.5"><StatusPill tone={event.direction === 'in' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-800'}>{event.kind}</StatusPill></td><td className="truncate px-3 py-2.5">{event.counterparty}</td><td className="truncate px-3 py-2.5">{event.projectName}<span className="block truncate text-xs text-muted-foreground">{event.contractNo}</span></td><td className={`whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums ${event.direction === 'in' ? 'text-emerald-700' : 'text-red-700'}`}>{event.direction === 'in' ? '+' : '−'}{money(event.amount)}</td></tr>)}</tbody></table></div>
          <div className="space-y-2 md:hidden">{allRows.length ? allRows.map((event) => <PlanningEventCard key={event.id} event={event} />) : <EmptyState title="Нет операций этого типа" />}</div>
          <div className="rounded-lg border p-3"><h3 className="text-sm font-semibold">Планы CRM · {monthName}</h3><p className="mt-1 text-xs text-muted-foreground">Сохранённые плановые операции отдельно от демо-примеров и фактических данных.</p>{crmPlansUnavailable ? <p className="mt-3 text-xs text-muted-foreground">Планы CRM сейчас недоступны.</p> : crmPlans.length ? <div className="mt-3 grid gap-2 sm:grid-cols-2">{crmPlans.map((plan) => <FinancePlanEventCard key={plan.id} plan={plan} />)}</div> : <p className="mt-3 text-xs text-muted-foreground">Планов CRM за этот месяц нет.</p>}</div>
        </div>}
      </Card>

      <Card className="p-3 sm:p-4">
        <div className="mb-2"><SectionTitle title="Прогноз остатка денежных средств" /><p className="mt-1 text-xs text-muted-foreground">Демо-сценарий с условным остатком {money(demoOpeningBalance)}. Он не использует планы CRM и не является актуальным прогнозом или остатком.</p></div>
        <div className="h-[205px] w-full">
          <ResponsiveContainer width="100%" height="100%"><LineChart data={forecast} margin={{ top: 8, right: 12, left: 8, bottom: 2 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="day" tick={{ fontSize: 10 }} /><YAxis width={66} tickFormatter={(value) => shortMoney(Number(value))} tick={{ fontSize: 10 }} />
            <Tooltip content={({ active, payload }) => {
              const point = payload?.[0]?.payload;
              if (!active || !point) return null;
              return <div className="rounded-md border bg-background p-2.5 text-xs shadow-md"><p className="font-semibold">{shortDate(point.date)}</p><p className={point.balance < 0 ? 'mt-1 font-medium text-red-700' : 'mt-1 font-medium text-emerald-700'}>Остаток: {money(point.balance)}</p><p className="text-emerald-700">Поступления: {money(point.income)}</p><p className="text-red-700">Выплаты: {money(point.expense)}</p></div>;
            }} />
            <ReferenceLine y={0} stroke="#dc2626" strokeDasharray="4 4" />
            <Line type="monotone" dataKey="positive" name="Остаток" stroke="#12805c" strokeWidth={2} dot={{ r: 2 }} connectNulls />
            <Line type="monotone" dataKey="negative" name="Дефицит" stroke="#dc2626" strokeWidth={2} dot={{ r: 3 }} connectNulls />
          </LineChart></ResponsiveContainer>
        </div>
        {negativePoint ? <div className="mt-2 rounded-lg border border-red-200 bg-red-50/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-start gap-2"><AlertTriangle size={16} className="mt-0.5 shrink-0 text-red-700" /><div><h3 className="text-xs font-semibold text-red-800">Возможный кассовый разрыв · демо</h3><p className="mt-0.5 text-xs text-red-800">{shortDate(negativePoint.date)} · предполагаемый дефицит до {money(maximumDeficit)}</p></div></div><Button variant="ghost" size="sm" className="h-7 gap-1 text-xs text-red-800" aria-expanded={riskExpanded} onClick={() => setRiskExpanded((open) => !open)}>{riskExpanded ? 'Скрыть состав' : 'Разобрать платежи'}<ChevronDown size={14} className={riskExpanded ? 'rotate-180 transition-transform' : 'transition-transform'} /></Button></div>
          {riskExpanded && <div className="mt-3 grid gap-2 border-t border-red-200 pt-3 md:grid-cols-2"><RiskList title="Выплаты до даты риска" rows={negativePayments} /><RiskList title="Ожидаемые поступления" rows={expectedReceipts} /></div>}
        </div> : <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">По выбранному демонстрационному сценарию отрицательный остаток не прогнозируется.</div>}
      </Card>
    </div>
  );
}

function PlanningEventCard({ event }: { event: PlanningEvent }) {
  return <div className="rounded-md border p-2.5"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-medium">{event.title}</p><p className="mt-0.5 truncate text-xs text-muted-foreground">{event.counterparty} · {event.projectName}</p><p className="truncate text-xs text-muted-foreground">{event.contractNo}</p></div><div className="shrink-0 text-right"><StatusPill tone={event.direction === 'in' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-800'}>{event.kind}</StatusPill><p className={`mt-1 text-xs font-semibold ${event.direction === 'in' ? 'text-emerald-700' : 'text-red-700'}`}>{event.direction === 'in' ? '+' : '−'}{money(event.amount)}</p></div></div></div>;
}

function FinancePlanEventCard({ plan }: { plan: FinancePlanRecord }) {
  const income = plan.direction === 'income';
  return <div className="rounded-md border border-violet-200 bg-violet-50/40 p-2.5"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-medium">{plan.counterparty}</p><p className="mt-0.5 truncate text-xs text-muted-foreground">{plan.purpose} · {plan.projectName}</p><p className="truncate text-xs text-muted-foreground">{plan.contractNo || 'Договор не указан'}</p></div><div className="shrink-0 text-right"><StatusPill tone="border-violet-200 bg-violet-50 text-violet-700">План CRM</StatusPill><p className={`mt-1 text-xs font-semibold ${income ? 'text-emerald-700' : 'text-red-700'}`}>{income ? '+' : '−'}{money(plan.amount)}</p><p className="text-xs text-muted-foreground">{shortDate(plan.plannedDate)}</p></div></div></div>;
}

function RiskList({ title, rows }: { title: string; rows: PlanningEvent[] }) {
  return <div className="rounded-md border border-red-200/70 bg-white/70 p-2.5"><p className="text-xs font-semibold text-red-900">{title}</p>{rows.length ? <ul className="mt-2 space-y-1.5">{rows.map((event) => <li key={event.id} className="flex justify-between gap-2 text-xs text-red-800"><span className="min-w-0 truncate">{event.title} · {event.counterparty}</span><b className="shrink-0">{event.direction === 'in' ? '+' : '−'}{money(event.amount)}</b></li>)}</ul> : <p className="mt-2 text-xs text-muted-foreground">Нет операций в выбранном сценарии.</p>}</div>;
}
