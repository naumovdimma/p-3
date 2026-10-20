import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, List, PanelsTopLeft } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { demoOpeningBalance, demoPlanningEvents } from '@/services/finance-workspace-demo';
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
      return { date, day: new Date(`${date}T12:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }), balance, positive: Math.max(0, balance), negative: Math.min(0, balance), income, expense };
    });
  }, []);

  const selectedEvents = eventsByDate[selectedDate] ?? [];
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
  const visibleDays = calendarScale === 'week'
    ? weekDates
    : calendarCells.map((day) => day === null ? null : dateKey(displayedMonth.getFullYear(), displayedMonth.getMonth(), day));
  const allRows = [...demoPlanningEvents].sort((a, b) => a.date.localeCompare(b.date)).filter((event) => tableFilter === 'all' || event.kind === tableFilter);

  const shiftCalendar = (by: number) => {
    if (calendarScale === 'week') {
      const next = new Date(selectedDateObject);
      next.setDate(next.getDate() + by * 7);
      const key = dateKey(next.getFullYear(), next.getMonth(), next.getDate());
      setSelectedDate(key);
      setDisplayedMonth(new Date(next.getFullYear(), next.getMonth(), 1));
      return;
    }
    const next = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() + by, 1);
    setDisplayedMonth(next);
    setSelectedDate(dateKey(next.getFullYear(), next.getMonth(), 1));
  };

  return (
    <div className="space-y-4">
      <Card className="p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><SectionTitle title="Платёжный календарь" /><p className="mt-1 text-[11px] text-muted-foreground">Поступления, закупки, налоги и выплаты · все события в календаре тестовые</p></div><div className="flex gap-1 rounded-md border bg-muted/40 p-1"><Button variant={view === 'calendar' ? 'secondary' : 'ghost'} size="sm" className="h-8 gap-1.5 text-xs" onClick={() => setView('calendar')}><PanelsTopLeft size={14} />Календарь</Button><Button variant={view === 'table' ? 'secondary' : 'ghost'} size="sm" className="h-8 gap-1.5 text-xs" onClick={() => setView('table')}><List size={14} />Таблица</Button></div></div>
        {view === 'calendar' ? <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(280px,0.75fr)]">
          <div className="rounded-lg border bg-background p-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-1"><Button aria-label={calendarScale === 'week' ? 'Предыдущая неделя' : 'Предыдущий месяц'} variant="ghost" size="icon" className="h-8 w-8" onClick={() => shiftCalendar(-1)}><ChevronLeft size={17} /></Button><h3 className="min-w-[150px] text-center text-sm font-semibold capitalize">{calendarScale === 'month' ? monthName : `${dayLabel(weekDates[0])} — ${dayLabel(weekDates[6])}`}</h3><Button aria-label={calendarScale === 'week' ? 'Следующая неделя' : 'Следующий месяц'} variant="ghost" size="icon" className="h-8 w-8" onClick={() => shiftCalendar(1)}><ChevronRight size={17} /></Button></div><div className="flex gap-1"><Button variant={calendarScale === 'week' ? 'secondary' : 'ghost'} size="sm" className="h-7 px-2 text-[11px]" onClick={() => setCalendarScale('week')}>Неделя</Button><Button variant={calendarScale === 'month' ? 'secondary' : 'ghost'} size="sm" className="h-7 px-2 text-[11px]" onClick={() => setCalendarScale('month')}>Месяц</Button></div></div>
            <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-muted-foreground">{['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((day) => <div key={day} className="py-1">{day}</div>)}</div>
            <div className="grid grid-cols-7 gap-1">{visibleDays.map((key, index) => {
              if (key === null) return <div key={`empty-${index}`} className="min-h-[60px] rounded-md bg-muted/20 sm:min-h-[72px]" />;
              const day = Number(key.slice(-2));
              const events = eventsByDate[key] ?? [];
              const income = events.filter((event) => event.direction === 'in').reduce((sum, event) => sum + event.amount, 0);
              const expense = events.filter((event) => event.direction === 'out').reduce((sum, event) => sum + event.amount, 0);
              const isSelected = key === selectedDate;
              return <button key={key} type="button" aria-pressed={isSelected} onClick={() => setSelectedDate(key)} className={`min-h-[60px] rounded-md border p-1 text-left transition-colors sm:min-h-[72px] ${isSelected ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'hover:bg-muted/40'} ${events.length ? 'bg-card' : 'border-transparent bg-muted/20'}`}><span className="text-xs font-medium">{day}{calendarScale === 'week' && <span className="ml-1 text-[9px] text-muted-foreground">{new Date(`${key}T12:00:00`).toLocaleDateString('ru-RU', { month: 'short' })}</span>}</span>{events.length > 0 && <span className="mt-1 block text-[9px] leading-3 text-muted-foreground">{events.length} оп.</span>}{income > 0 && <span className="block truncate text-[9px] font-medium text-emerald-700">+{shortMoney(income)}</span>}{expense > 0 && <span className="block truncate text-[9px] font-medium text-red-700">−{shortMoney(expense)}</span>}</button>;
            })}</div>
          </div>
          <div className="rounded-lg border bg-background p-3"><h3 className="text-sm font-semibold">Операции · {dayLabel(selectedDate)}</h3><p className="mt-1 text-[11px] text-muted-foreground">Плановые и фактические записи не синхронизированы.</p><div className="mt-3 space-y-2">{selectedEvents.length ? selectedEvents.map((event) => <PlanningEventCard key={event.id} event={event} />) : <EmptyState title="На эту дату нет демонстрационных операций" />}</div></div>
        </div> : <div className="space-y-3">
          <div className="flex flex-wrap gap-2"><Select value={tableFilter} onValueChange={setTableFilter}><SelectTrigger className="h-9 w-[190px] text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Все операции</SelectItem>{['Поступление', 'Выплата', 'Налог', 'Закупка', 'Просрочка'].map((kind) => <SelectItem key={kind} value={kind}>{kind}</SelectItem>)}</SelectContent></Select></div>
          <div className="hidden overflow-x-auto rounded-lg border md:block"><table className="w-full min-w-[700px] text-left text-xs"><thead className="bg-muted/60"><tr>{['Дата', 'Операция', 'Контрагент', 'Проект / договор', 'Сумма'].map((label) => <th key={label} className="px-3 py-2.5 font-medium text-muted-foreground">{label}</th>)}</tr></thead><tbody>{allRows.map((event) => <tr key={event.id} className="border-t"><td className="px-3 py-2.5">{shortDate(event.date)}</td><td className="px-3 py-2.5"><StatusPill tone={event.direction === 'in' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-800'}>{event.kind}</StatusPill></td><td className="px-3 py-2.5">{event.counterparty}</td><td className="px-3 py-2.5">{event.projectName}<span className="block text-[10px] text-muted-foreground">{event.contractNo}</span></td><td className={`px-3 py-2.5 font-semibold tabular-nums ${event.direction === 'in' ? 'text-emerald-700' : 'text-red-700'}`}>{event.direction === 'in' ? '+' : '−'}{money(event.amount)}</td></tr>)}</tbody></table></div>
          <div className="space-y-2 md:hidden">{allRows.length ? allRows.map((event) => <PlanningEventCard key={event.id} event={event} />) : <EmptyState title="Нет операций этого типа" />}</div>
        </div>}
      </Card>

      <Card className="p-3 sm:p-4"><div className="mb-3"><SectionTitle title="Прогноз движения денежных средств" /><p className="mt-1 text-[11px] text-muted-foreground">Расчётный пример: начальный условный остаток {money(demoOpeningBalance)} · только плановые демонстрационные события</p></div>
        <div className="h-[260px] w-full"><ResponsiveContainer width="100%" height="100%"><AreaChart data={forecast} margin={{ top: 8, right: 8, left: 8, bottom: 2 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="day" tick={{ fontSize: 10 }} /><YAxis width={66} tickFormatter={(value) => shortMoney(Number(value))} tick={{ fontSize: 10 }} /><Tooltip formatter={(value) => money(Number(value))} labelFormatter={(_, payload) => payload?.[0]?.payload?.date ?? ''} /><ReferenceLine y={0} stroke="#dc2626" strokeDasharray="4 4" /><Area type="monotone" dataKey="positive" name="Остаток выше нуля · демо" stroke="#12805c" fill="#12805c" fillOpacity={0.15} connectNulls /><Area type="monotone" dataKey="negative" name="Дефицит · демо" stroke="#dc2626" fill="#dc2626" fillOpacity={0.22} connectNulls /></AreaChart></ResponsiveContainer></div>
        {negativePoint ? <div className="mt-4 rounded-lg border border-red-200 bg-red-50/70 p-3"><div className="flex items-start gap-2"><AlertTriangle size={17} className="mt-0.5 shrink-0 text-red-700" /><div><h3 className="text-sm font-semibold text-red-800">Возможный кассовый разрыв · демо</h3><p className="mt-1 text-xs text-red-800">Предполагаемая дата: {shortDate(negativePoint.date)} · максимальный модельный дефицит: <b>{money(maximumDeficit)}</b></p><p className="mt-1 text-xs text-red-800">Для покрытия модельных выплат потребуется дополнительно {money(maximumDeficit)} к указанной дате.</p></div></div><div className="mt-3 grid gap-3 md:grid-cols-2"><RiskList title="Учитываемые выплаты" rows={negativePayments} /><RiskList title="Ожидаемые поступления" rows={expectedReceipts} /></div></div> : <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">По выбранному демонстрационному сценарию отрицательный остаток не прогнозируется.</div>}
      </Card>
    </div>
  );
}

function PlanningEventCard({ event }: { event: PlanningEvent }) {
  return <div className="rounded-md border p-2.5"><div className="flex items-start justify-between gap-2"><div><p className="text-xs font-medium">{event.title}</p><p className="mt-0.5 text-[10px] text-muted-foreground">{event.counterparty} · {event.projectName}</p><p className="text-[10px] text-muted-foreground">{event.contractNo}</p></div><div className="text-right"><StatusPill tone={event.direction === 'in' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-800'}>{event.kind}</StatusPill><p className={`mt-1 text-xs font-semibold ${event.direction === 'in' ? 'text-emerald-700' : 'text-red-700'}`}>{event.direction === 'in' ? '+' : '−'}{money(event.amount)}</p></div></div></div>;
}

function RiskList({ title, rows }: { title: string; rows: PlanningEvent[] }) {
  return <div className="rounded-md border border-red-200/70 bg-white/70 p-2.5"><p className="text-[11px] font-semibold text-red-900">{title}</p>{rows.length ? <ul className="mt-2 space-y-1.5">{rows.map((event) => <li key={event.id} className="flex justify-between gap-2 text-[10px] text-red-800"><span>{event.title} · {event.counterparty}</span><b className="shrink-0">{event.direction === 'in' ? '+' : '−'}{money(event.amount)}</b></li>)}</ul> : <p className="mt-2 text-[10px] text-muted-foreground">Нет операций в выбранном сценарии.</p>}</div>;
}
