import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EntityComments, type EntityCommentsHandle } from '@/components/comments/EntityComments';
import { TaskCreateDialog } from '@/components/tasks/TaskCreateDialog';
import { monthlyApi, subscribeMonthly } from '@/services/monthly-projects';
import { monthlyManualTasksApi } from '@/services/monthly-manual-tasks';
import { money, monthlyProjectsForClosingMonth, shortDate } from '@/lib/finance-workspace';
import { MONTHLY_COLUMNS, type MonthlyProject, type MonthlyServiceCycle } from '@/types/monthly-project';
import { useRole } from '@/contexts/RoleContext';
import { EmptyState, QuickFilters, SectionTitle, StatStrip, StatusPill, WorkspaceDetailSheet } from './WorkspacePrimitives';
import { DemoClosingsPanel } from './DemoClosingsPanel';

type Filter = 'all' | 'cycle' | 'missing';
interface ClosingRow {
  id: string;
  number: string;
  counterparty: string;
  project: string;
  amount: number;
  period: string;
  serviceStatus: string;
  cycle?: MonthlyServiceCycle;
  projectRecord: MonthlyProject;
}

const filterOptions = [
  { value: 'all', label: 'Все договоры' },
  { value: 'cycle', label: 'Цикл есть в CRM' },
  { value: 'missing', label: 'Нет цикла в CRM' },
];

function monthLabel(value: string) {
  if (!value) return '—';
  return new Date(`${value}-01T12:00:00`).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
}

function projectPeriod(project: MonthlyProject) {
  return `${shortDate(project.contract_start_date)} — ${shortDate(project.contract_end_date)}`;
}

function missingDetails(project: MonthlyProject) {
  return [!project.client_name && 'контрагент', !project.client_inn && 'ИНН', !project.monthly_amount && 'ежемесячная сумма']
    .filter(Boolean) as string[];
}

export function ClosingsTab({ month: initialMonth, focus = false, focusRequestId = 0 }: { month: string; focus?: boolean; focusRequestId?: number }) {
  const { role } = useRole();
  const canManage = ['director', 'deputy_director', 'head_manager', 'object_manager', 'admin', 'chief_accountant', 'accountant'].includes(role ?? '');
  const [month, setMonth] = useState(initialMonth);
  const [monthlyProjects, setMonthlyProjects] = useState<MonthlyProject[]>(() => monthlyApi.list());
  const [loaded, setLoaded] = useState(false);
  const [selectedRow, setSelectedRow] = useState<ClosingRow | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const notesRef = useRef<EntityCommentsHandle>(null);

  useEffect(() => setMonth(initialMonth), [initialMonth]);
  useEffect(() => { if (focus) setFilter('missing'); }, [focus, focusRequestId]);
  useEffect(() => {
    let active = true;
    const sync = () => { if (active) setMonthlyProjects(monthlyApi.list()); };
    const unsubscribe = subscribeMonthly(sync);
    void monthlyApi.refresh().finally(() => {
      if (active) { setMonthlyProjects(monthlyApi.list()); setLoaded(true); }
    });
    return () => { active = false; unsubscribe(); };
  }, []);

  const rows = useMemo(() => {
    const [year, monthNumber] = month.split('-').map(Number);
    return monthlyProjectsForClosingMonth(monthlyProjects, month).map((project): ClosingRow => {
      const cycle = project.cycles.find((item) => item.period_year === year && item.period_month === monthNumber);
      return {
        id: `crm-${project.id}`,
        number: project.request_number,
        counterparty: project.client_name || 'Контрагент не указан',
        project: project.title,
        amount: cycle?.amount ?? project.monthly_amount,
        period: projectPeriod(project),
        serviceStatus: MONTHLY_COLUMNS.find((column) => column.key === project.status)?.title ?? project.status,
        cycle,
        projectRecord: project,
      };
    });
  }, [month, monthlyProjects]);

  const filteredRows = useMemo(() => rows.filter((row) => filter === 'all'
    || (filter === 'cycle' && Boolean(row.cycle))
    || (filter === 'missing' && !row.cycle)), [rows, filter]);
  const cycleCount = rows.filter((row) => row.cycle).length;
  const missingCycleCount = rows.length - cycleCount;
  const missing = selectedRow ? missingDetails(selectedRow.projectRecord) : [];
  const selectedStatus = selectedRow
    ? { label: selectedRow.serviceStatus, tone: selectedRow.cycle ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-amber-200 bg-amber-50 text-amber-800' }
    : undefined;
  const history = selectedRow?.projectRecord.cycles ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2"><label htmlFor="closing-month" className="text-xs font-medium">Расчётный месяц</label><Input id="closing-month" type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="h-8 w-[155px] bg-card text-xs" /></div>
        <span className="text-xs text-muted-foreground">Данные бухгалтерских документов и оплаты из 1С недоступны: подключение не настроено.</span>
      </div>
      <StatStrip items={[
        { label: 'Договоров с ежемесячными обязательствами', value: String(rows.length) },
        { label: 'Документы сформированы', value: 'Нет данных' },
        { label: 'Ожидают формирования', value: 'Нет данных' },
        { label: 'Требуют внимания', value: 'Нет данных' },
      ]} />
      <p className="px-1 text-xs text-muted-foreground">Цикл учёта ТО в CRM: {cycleCount} · без цикла: {missingCycleCount}. Этап CRM не подтверждает статус бухгалтерских документов или оплаты.</p>

      <Card className="overflow-hidden">
        <div className="space-y-3 border-b p-3">
          <SectionTitle title={`Контроль ежемесячных закрытий · ${monthLabel(month)}`} count={filteredRows.length} />
          <QuickFilters options={filterOptions} value={filter} onChange={(value) => setFilter(value as Filter)} />
        </div>
        {filteredRows.length ? <>
          <div className="hidden overflow-hidden md:block"><table className="w-full table-fixed text-left text-sm">
            <thead className="bg-muted/60 text-muted-foreground"><tr>
              <th className="w-[25%] px-3 py-2.5 font-medium">Договор и контрагент</th><th className="w-[125px] px-3 py-2.5 text-right font-medium">Сумма / месяц</th><th className="w-[165px] px-3 py-2.5 font-medium">Расчётный месяц</th><th className="w-[190px] px-3 py-2.5 font-medium">Этап обслуживания · CRM</th><th className="px-3 py-2.5 font-medium">Документы · 1С</th><th className="px-3 py-2.5 font-medium">Оплата · 1С</th>
            </tr></thead>
            <tbody>{filteredRows.map((row) => <tr key={row.id} tabIndex={0} role="button" onClick={() => setSelectedRow(row)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setSelectedRow(row); }} className="h-12 cursor-pointer border-t hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
              <td className="truncate px-3 py-2.5"><span className="block truncate font-medium">{row.number} · {row.counterparty}</span><span className="block truncate text-xs text-muted-foreground">{row.project}</span></td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums">{money(row.amount)}</td><td className="truncate whitespace-nowrap px-3 py-2.5 text-xs">{monthLabel(month)}</td>
              <td className="px-3 py-2.5"><StatusPill tone="border-blue-200 bg-blue-50 text-blue-800">{row.serviceStatus}</StatusPill></td>
              <td className="px-3 py-2.5 text-xs text-muted-foreground">Нет актуальных данных</td><td className="px-3 py-2.5 text-xs text-muted-foreground">Нет актуальных данных</td>
            </tr>)}</tbody>
          </table></div>
          <div className="space-y-2 p-2 md:hidden">{filteredRows.map((row) => <button key={row.id} type="button" onClick={() => setSelectedRow(row)} className="w-full rounded-lg border bg-background p-3 text-left">
            <div className="flex items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate text-sm font-semibold">{row.number} · {row.counterparty}</span><span className="block truncate text-xs text-muted-foreground">{row.project}</span></span><StatusPill tone={row.cycle ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-amber-200 bg-amber-50 text-amber-800'}>{row.cycle ? 'Цикл есть в CRM' : 'Нет цикла CRM'}</StatusPill></div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs"><span>Сумма / месяц: <b>{money(row.amount)}</b></span><span>Период: {monthLabel(month)}</span><span className="text-muted-foreground">Документы 1С: нет данных</span><span className="text-muted-foreground">Оплата 1С: нет данных</span></div>
          </button>)}</div>
        </> : <div className="p-4"><EmptyState title={loaded ? 'Договоров по фильтрам не найдено' : 'Загружаем договоры CRM'}>Здесь отображаются только существующие ежемесячные записи CRM. Примеры не смешиваются с реальными карточками.</EmptyState></div>}
      </Card>

      <WorkspaceDetailSheet open={!!selectedRow} onOpenChange={(open) => { if (!open) setSelectedRow(null); }}
        title={selectedRow ? `${selectedRow.number} · ${selectedRow.counterparty}` : 'Договор'}
        description={selectedRow ? `${selectedRow.project} · данные договора из CRM` : undefined}
        status={selectedStatus}
        amount={selectedRow && <><p className="text-xs text-muted-foreground">Ежемесячная сумма</p><p className="mt-1 text-2xl font-semibold tabular-nums">{money(selectedRow.amount)}</p></>}>
        {selectedRow && <>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Договор и расчётный период</h3><dl className="space-y-2 text-xs"><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Срок договора</dt><dd className="text-right font-medium">{selectedRow.period}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Расчётный месяц</dt><dd className="text-right font-medium capitalize">{monthLabel(month)}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Этап обслуживания · CRM</dt><dd className="text-right font-medium">{selectedRow.serviceStatus}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Цикл учёта ТО · CRM</dt><dd className="text-right font-medium">{selectedRow.cycle ? 'Создан' : 'Не найден'}</dd></div></dl></section>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Бухгалтерские данные</h3><div className="rounded-md border border-dashed p-3 text-xs"><p className="font-medium">Нет актуальных данных из 1С</p><p className="mt-1 text-muted-foreground">Статусы формирования документов и оплаты не выводятся из записей CRM. Подключение к 1С не настроено.</p></div></section>
          {(missing.length > 0 || !selectedRow.cycle) && <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Что проверить в CRM</h3><p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{missing.length ? `В карточке не указано: ${missing.join(', ')}.` : `Для расчётного месяца ${monthLabel(month)} цикл учёта ТО в CRM не найден.`}</p></section>}
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">История циклов CRM</h3>{history.length ? <div className="space-y-2">{[...history].sort((a, b) => b.period_year - a.period_year || b.period_month - a.period_month).map((cycle) => <div key={cycle.id} className="rounded-md border px-3 py-2 text-xs"><p className="font-medium">{new Date(cycle.period_year, cycle.period_month - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })}</p><p className="mt-1 text-muted-foreground">Цикл учёта ТО сохранён в CRM; сведения о документах и оплате из 1С недоступны.</p></div>)}</div> : <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">Истории циклов CRM пока нет.</p>}</section>
          <div className="flex flex-wrap gap-2">
            <a href={`/monthly?monthly=${encodeURIComponent(selectedRow.projectRecord.id)}`} className="inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium text-primary hover:bg-muted/40">Открыть договор в CRM <ExternalLink size={13} /></a>
            {canManage && <>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setTaskDialogOpen(true)}>Создать задачу</Button>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => notesRef.current?.scrollIntoView()}>Добавить внутреннюю заметку</Button>
            </>}
          </div>
          <EntityComments ref={notesRef} entityType="monthly_project" entityId={selectedRow.projectRecord.id} readOnly={!canManage} label="Внутренние заметки" />
        </>}
      </WorkspaceDetailSheet>
      {selectedRow && <TaskCreateDialog
        open={taskDialogOpen}
        onOpenChange={setTaskDialogOpen}
        contextTitle={selectedRow.projectRecord.title}
        defaultStage={selectedRow.projectRecord.status}
        stageOptions={MONTHLY_COLUMNS.map((column) => ({ value: column.key, label: column.title }))}
        onSubmit={async (task) => {
          if (!selectedRow) return;
          await monthlyManualTasksApi.create({
            monthly_project_id: String(selectedRow.projectRecord.id),
            stage: task.stage,
            title: task.title,
            description: task.description,
            assignee_role: task.assignee_role,
            assignee_name: task.assignee_name,
            priority: task.priority,
            deadline: task.deadline,
            created_by: task.created_by,
          });
        }}
      />}
      <DemoClosingsPanel />
    </div>
  );
}
