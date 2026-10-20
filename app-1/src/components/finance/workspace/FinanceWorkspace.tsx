import { useMemo, useState } from 'react';
import { CalendarDays, FileText, RefreshCw, Wallet } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { currentPeriod } from '@/lib/finance-workspace';
import type { PeriodMode, PeriodRange } from '@/types/finance-workspace';
import { DemoBanner } from './WorkspacePrimitives';
import { PaymentsTab } from './PaymentsTab';
import { ClosingsTab } from './ClosingsTab';
import { DocumentsTab } from './DocumentsTab';
import { ProjectFinanceTab } from './ProjectFinanceTab';
import { PlanningTab } from './PlanningTab';

const periodName: Record<PeriodMode, string> = {
  month: 'Месяц', quarter: 'Квартал', year: 'Год', custom: 'Произвольный период',
};

function periodText(period: PeriodRange) {
  const format = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
  if (period.mode === 'month') return new Date(`${period.start}T12:00:00`).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
  if (period.mode === 'year') return period.start.slice(0, 4);
  return `${format(period.start)} — ${format(period.end)}`;
}

export function FinanceWorkspace() {
  const [period, setPeriod] = useState<PeriodRange>(() => currentPeriod());
  const [tab, setTab] = useState('payments');
  const dates = useMemo(() => period, [period]);

  const changeMode = (mode: PeriodMode) => {
    if (mode === 'custom') setPeriod({ ...period, mode });
    else setPeriod(currentPeriod(mode));
  };

  const changeDate = (key: 'start' | 'end', value: string) => setPeriod((valueNow) => ({ ...valueNow, mode: 'custom', [key]: value }));

  return (
    <div className="h-full overflow-auto bg-muted/30 px-3 py-4 sm:px-5 lg:px-6">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-4">
        <header className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-primary/10 p-2 text-primary"><Wallet size={20} /></div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight">Финансы</h1>
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800">Демо-режим</span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Платежи, ежемесячные закрытия и контроль документов</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-md border bg-card px-2.5 py-1.5 text-xs text-muted-foreground">
              <RefreshCw size={13} /> <span>1С: ожидает интеграции</span>
            </div>
            <Select value={period.mode} onValueChange={(value) => changeMode(value as PeriodMode)}>
              <SelectTrigger aria-label="Период" className="h-9 w-[175px] bg-card text-xs"><CalendarDays size={14} className="mr-2 shrink-0" /><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.entries(periodName) as [PeriodMode, string][]).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
            {period.mode === 'custom' ? (
              <div className="flex items-center gap-1">
                <Input aria-label="Начало периода" type="date" value={period.start} onChange={(event) => changeDate('start', event.target.value)} className="h-9 w-[145px] bg-card text-xs" />
                <span className="text-muted-foreground">—</span>
                <Input aria-label="Конец периода" type="date" value={period.end} onChange={(event) => changeDate('end', event.target.value)} className="h-9 w-[145px] bg-card text-xs" />
              </div>
            ) : (
              <span className="min-w-[110px] text-right text-xs font-medium capitalize text-foreground">{periodText(period)}</span>
            )}
          </div>
        </header>

        <DemoBanner />

        <Tabs value={tab} onValueChange={setTab} className="space-y-4">
          <div className="overflow-x-auto">
            <TabsList className="h-auto min-w-max justify-start rounded-lg border bg-card p-1">
              <TabsTrigger value="payments" className="gap-2 px-3 py-2 text-xs sm:text-sm"><Wallet size={15} />Платежи</TabsTrigger>
              <TabsTrigger value="closings" className="gap-2 px-3 py-2 text-xs sm:text-sm"><FileText size={15} />Договоры и закрытия</TabsTrigger>
              <TabsTrigger value="documents" className="gap-2 px-3 py-2 text-xs sm:text-sm"><FileText size={15} />Документы</TabsTrigger>
              <TabsTrigger value="projects" className="px-3 py-2 text-xs sm:text-sm">Финансы проектов</TabsTrigger>
              <TabsTrigger value="planning" className="px-3 py-2 text-xs sm:text-sm">Планирование</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="payments" className="mt-0"><PaymentsTab period={dates} /></TabsContent>
          <TabsContent value="closings" className="mt-0"><ClosingsTab /></TabsContent>
          <TabsContent value="documents" className="mt-0"><DocumentsTab period={dates} /></TabsContent>
          <TabsContent value="projects" className="mt-0"><ProjectFinanceTab /></TabsContent>
          <TabsContent value="planning" className="mt-0"><PlanningTab /></TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
