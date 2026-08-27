import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts';
import { TrendingUp, CalendarIcon } from 'lucide-react';
import { mockRevenueStructure, mockQuarterForecast } from '@/services/finance-data';

import { cn } from '@/lib/utils';
import { format, getDaysInMonth } from 'date-fns';

type PeriodType = 'day' | 'month' | 'year' | 'custom';

const availableYears = [2024, 2025, 2026];
const monthNames = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];

function generateDayData(year: number, month: number, day: number) {
  // Hourly data for a single day
  return Array.from({ length: 24 }, (_, h) => ({
    period: `${String(h).padStart(2, '0')}:00`,
    income: Math.round(5_000 + Math.random() * 25_000),
  }));
}

function generateMonthData(year: number, month: number) {
  const days = getDaysInMonth(new Date(year, month));
  return Array.from({ length: days }, (_, i) => ({
    period: `${i + 1}`,
    income: Math.round(30_000 + Math.random() * 120_000),
  }));
}

function generateYearData(year: number) {
  return monthNames.map((m, i) => ({
    period: m,
    income: Math.round(800_000 + Math.random() * 1_200_000),
  }));
}

function generateRangeData(from: Date, to: Date) {
  const result: { period: string; income: number }[] = [];
  const d = new Date(from);
  while (d <= to && result.length < 60) {
    result.push({
      period: format(d, 'dd.MM'),
      income: Math.round(30_000 + Math.random() * 120_000),
    });
    d.setDate(d.getDate() + 1);
  }
  return result;
}

function fmt(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}М`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}К`;
  return String(n);
}

function fmtCurrency(n: number) {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(n);
}

export function RevenueAnalytics() {
  const [period, setPeriod] = useState<PeriodType>('month');
  const [selectedYear, setSelectedYear] = useState(2026);
  const [selectedMonth, setSelectedMonth] = useState(1); // 0-indexed
  const [selectedDay, setSelectedDay] = useState(12);
  const [dateRange, setDateRange] = useState<{ from?: Date; to?: Date }>({});
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [dayPickerOpen, setDayPickerOpen] = useState(false);

  const data = useMemo(() => {
    switch (period) {
      case 'day': return generateDayData(selectedYear, selectedMonth, selectedDay);
      case 'month': return generateMonthData(selectedYear, selectedMonth);
      case 'year': return generateYearData(selectedYear);
      case 'custom':
        if (dateRange.from && dateRange.to) return generateRangeData(dateRange.from, dateRange.to);
        return generateMonthData(selectedYear, selectedMonth);
    }
  }, [period, selectedYear, selectedMonth, selectedDay, dateRange]);

  const totalIncome = data.reduce((s, d) => s + d.income, 0);

  const periodDescription = useMemo(() => {
    switch (period) {
      case 'day': return `${selectedDay} ${monthNames[selectedMonth]} ${selectedYear}`;
      case 'month': return `${monthNames[selectedMonth]} ${selectedYear}`;
      case 'year': return `${selectedYear} год`;
      case 'custom':
        if (dateRange.from && dateRange.to) return `${format(dateRange.from, 'dd.MM.yy')} – ${format(dateRange.to, 'dd.MM.yy')}`;
        return 'Выберите промежуток';
    }
  }, [period, selectedYear, selectedMonth, selectedDay, dateRange]);

  return (
    <div className="space-y-5">
      <h2 className="typo-h2">Глобальный доход и Аналитика</h2>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Revenue Chart */}
        <Card className="shadow-none lg:col-span-2 flex flex-col">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <CardTitle className="typo-h3">Доход</CardTitle>
                <div className="flex items-center gap-2 mt-1">
                  <span className="typo-h2 tabular-nums">{fmtCurrency(totalIncome)}</span>
                  <span className="typo-descriptor">· {periodDescription}</span>
                </div>
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                {/* Period buttons */}
                {(['day', 'month', 'year'] as PeriodType[]).map((p) => (
                  <Button
                    key={p}
                    variant={period === p ? 'default' : 'ghost'}
                    size="sm"
                    className="h-7"
                    onClick={() => setPeriod(p)}
                  >
                    {{ day: 'День', month: 'Месяц', year: 'Год' }[p]}
                  </Button>
                ))}
                {/* Custom range */}
                <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant={period === 'custom' ? 'default' : 'ghost'}
                      size="sm"
                      className="h-7 gap-1.5"
                    >
                      <CalendarIcon size={12} />
                      Промежуток
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="end">
                    <Calendar
                      mode="range"
                      selected={dateRange.from && dateRange.to ? { from: dateRange.from, to: dateRange.to } : undefined}
                      onSelect={(range) => {
                        if (range) {
                          setDateRange({ from: range.from, to: range.to });
                          if (range.from && range.to) {
                            setPeriod('custom');
                            setCalendarOpen(false);
                          }
                        }
                      }}
                      className="p-3 pointer-events-auto"
                      numberOfMonths={2}
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {/* Sub-selectors */}
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              {period === 'day' && (
                <>
                  <Popover open={dayPickerOpen} onOpenChange={setDayPickerOpen}>
                    <PopoverTrigger asChild>
                      <Button variant="outline" size="sm" className="h-7 gap-1.5">
                        <CalendarIcon size={12} />
                        {selectedDay} {monthNames[selectedMonth]} {selectedYear}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={new Date(selectedYear, selectedMonth, selectedDay)}
                        onSelect={(date) => {
                          if (date) {
                            setSelectedYear(date.getFullYear());
                            setSelectedMonth(date.getMonth());
                            setSelectedDay(date.getDate());
                            setDayPickerOpen(false);
                          }
                        }}
                        className="p-3 pointer-events-auto"
                      />
                    </PopoverContent>
                  </Popover>
                </>
              )}
              {period === 'month' && (
                <>
                  <Select value={String(selectedMonth)} onValueChange={(v) => setSelectedMonth(Number(v))}>
                    <SelectTrigger className="h-7 w-auto min-w-[100px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {monthNames.map((m, i) => (
                        <SelectItem key={i} value={String(i)}>{m}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={String(selectedYear)} onValueChange={(v) => setSelectedYear(Number(v))}>
                    <SelectTrigger className="h-7 w-auto min-w-[80px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {availableYears.map((y) => (
                        <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </>
              )}
              {period === 'year' && (
                <Select value={String(selectedYear)} onValueChange={(v) => setSelectedYear(Number(v))}>
                  <SelectTrigger className="h-7 w-auto min-w-[80px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {availableYears.map((y) => (
                      <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </CardHeader>
          <CardContent className="flex-1 min-h-0">
            <div className="h-full min-h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data}>
                  <defs>
                    <linearGradient id="gradIncome" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="period" tick={{ fontSize: 14, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={fmt} tick={{ fontSize: 14, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} width={50} />
                  <Tooltip
                    formatter={(value: number) => fmtCurrency(value)}
                    contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px', fontSize: '14px' }}
                  />
                  <Area type="monotone" dataKey="income" name="Доход" stroke="hsl(var(--primary))" fill="url(#gradIncome)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Revenue Structure Pie */}
        <Card className="shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="typo-h3">Структура дохода</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[180px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={mockRevenueStructure}
                    dataKey="amount"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    outerRadius={70}
                    innerRadius={40}
                    strokeWidth={2}
                    stroke="hsl(var(--card))"
                  >
                    {mockRevenueStructure.map((item, i) => (
                      <Cell key={i} fill={item.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number) => fmtCurrency(value)}
                    contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px', fontSize: '14px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1.5 mt-2">
              {mockRevenueStructure.map((item) => (
                <div key={item.category} className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: item.color }} />
                  <span className="typo-descriptor flex-1 truncate">{item.category}</span>
                  <span className="typo-text tabular-nums font-medium">{fmt(item.amount)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quarter Forecast */}
      <Card className="shadow-none">
        <CardContent className="p-5 flex items-center gap-6 flex-wrap">
          <div>
            <p className="typo-descriptor">Прогноз на {mockQuarterForecast.quarter}</p>
            <p className="typo-h2 mt-0.5">{fmtCurrency(mockQuarterForecast.total)}</p>
          </div>
          <div className="flex gap-6 flex-wrap">
            <div>
              <p className="typo-descriptor">Воронка продаж</p>
              <p className="typo-text font-medium tabular-nums">{fmtCurrency(mockQuarterForecast.pipelineAmount)}</p>
            </div>
            <div>
              <p className="typo-descriptor">Действующие ТО</p>
              <p className="typo-text font-medium tabular-nums">{fmtCurrency(mockQuarterForecast.contractsAmount)}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
