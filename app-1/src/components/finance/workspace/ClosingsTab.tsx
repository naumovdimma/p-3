import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EntityComments, type EntityCommentsHandle } from '@/components/comments/EntityComments';
import { TaskCreateDialog } from '@/components/tasks/TaskCreateDialog';
import { monthlyApi, subscribeMonthly } from '@/services/monthly-projects';
import { monthlyManualTasksApi } from '@/services/monthly-manual-tasks';
import { demoContracts } from '@/services/finance-workspace-demo';
import { money, monthlyProjectsForClosingMonth, shortDate } from '@/lib/finance-workspace';
import { MONTHLY_COLUMNS, type MonthlyProject, type MonthlyServiceCycle } from '@/types/monthly-project';
import type { DemoContract } from '@/types/finance-workspace';
import { useRole } from '@/contexts/RoleContext';
import { EmptyState, QuickFilters, SectionTitle, StatStrip, StatusPill, WorkspaceDetailSheet } from './WorkspacePrimitives';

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
  projectRecord?: MonthlyProject;
  demoContract?: DemoContract;
  documentStatus: string;
  paymentStatus: string;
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
        documentStatus: 'Нет данных',
        paymentStatus: 'Нет данных',
      };
    });
  }, [month, monthlyProjects]);

  const demoRows: ClosingRow[] = demoContracts.filter((contract) => contract.calculationMonth === month).map((contract) => {
    const currentCycle = contract.cycles.find((cycle) => cycle.month.toLocaleLowerCase('ru-RU') === monthLabel(month).split(' ')[0]);
    const documentStatus = contract.status === 'closed' ? 'Документы сформированы' : contract.status === 'error' ? 'Требует проверки' : contract.status === 'waiting' ? 'Формирование ожидается' : 'Документы не обнаружены';
    return {
      id: `demo-${contract.id}`, number: contract.number, counterparty: contract.counterparty,
      project: contract.projectName, amount: contract.monthlyAmount, period: `${shortDate(contract.startDate)} — ${shortDate(contract.endDate)}`,
      serviceStatus: 'Услуга оказана · демо CRM', demoContract: contract,
      documentStatus, paymentStatus: currentCycle?.payment ?? 'Нет данных',
    };
  });

  const filteredRows = useMemo(() => rows.filter((row) => filter === 'all'
    || (filter === 'cycle' && Boolean(row.cycle))
    || (filter === 'missing' && !row.cycle)), [rows, filter]);
  const visibleRows = [...rows, ...demoRows];
  const cycleCount = rows.filter((row) => row.cycle).length;
  const missingCycleCount = rows.length - cycleCount;
  const missing = selectedRow?.projectRecord ? missingDetails(selectedRow.projectRecord) : [];
  const selectedStatus = selectedRow
    ? { label: selectedRow.demoContract ? 'Демо · выгрузка 1С' : selectedRow.serviceStatus, tone: selectedRow.demoContract ? 'border-violet-200 bg-violet-50 text-violet-800' : selectedRow.cycle ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-amber-200 bg-amber-50 text-amber-800' }
    : undefined;
  const history = selectedRow?.projectRecord?.cycles ?? [];
  const demoFormed = demoRows.filter((row) => row.documentStatus === 'Документы сформированы').length;
  const demoPending = demoRows.filter((row) => ['Формирование ожидается', 'Документы не обнаружены'].includes(row.documentStatus)).length;
  const demoAttention = demoRows.filter((row) => row.documentStatus === 'Требует проверки').length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2"><label htmlFor="closing-month" className="text-xs font-medium">Расчётный месяц</label><Input id="closing-month" type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="h-8 w-[155px] bg-card text-xs" /></div>
        <span className="text-xs text-muted-foreground">Демо-выгрузка 1С · это пример отображения, не реальные данные</span>
      </div>
      <StatStrip items={[
        { label: 'Договоров с ежемесячными обязательствами', value: String(rows.length + demoRows.length) },
        { label: 'Документы сформированы · демо', value: String(demoFormed), tone: 'green' },
        { label: 'Ожидают формирования · демо', value: String(demoPending), tone: 'amber' },
        { label: 'Требуют внимания · демо', value: String(demoAttention), tone: demoAttention ? 'red' : undefined },
      ]} />
      <p className="px-1 text-xs text-muted-foreground">В примере статусы показаны так, как могли бы прийти из 1С; реальные данные пока не подключены. Циклы CRM: {cycleCount} · без цикла: {missingCycleCount}.</p>

      <Card className="overflow-hidden">
        <div className="space-y-3 border-b p-3">
          <SectionTitle title={`Контроль ежемесячных закрытий · ${monthLabel(month)}`} count={filteredRows.length + demoRows.length} />
          <QuickFilters options={filterOptions} value={filter} onChange={(value) => setFilter(value as Filter)} />
        </div>
        {visibleRows.length ? <>
          <div className="hidden overflow-hidden md:block"><table className="w-full table-fixed text-left text-sm">
            <thead className="bg-muted/60 text-muted-foreground"><tr>
              <th className="w-[25%] px-3 py-2.5 font-medium">Договор и контрагент</th><th className="w-[125px] px-3 py-2.5 text-right font-medium">Сумма / месяц</th><th className="w-[165px] px-3 py-2.5 font-medium">Расчётный месяц</th><th className="w-[190px] px-3 py-2.5 font-medium">Этап обслуживания · CRM</th><th className="px-3 py-2.5 font-medium">Документы · 1С</th><th className="px-3 py-2.5 font-medium">Оплата · 1С</th>
            </tr></thead>
            <tbody>{visibleRows.map((row) => <tr key={row.id} tabIndex={0} role="button" onClick={() => setSelectedRow(row)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setSelectedRow(row); }} className="h-12 cursor-pointer border-t hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
              <td className="truncate px-3 py-2.5"><span className="block truncate font-medium">{row.number} · {row.counterparty}</span><span className="block truncate text-xs text-muted-foreground">{row.project}{row.demoContract ? ' · Демо' : ''}</span></td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums">{money(row.amount)}</td><td className="truncate whitespace-nowrap px-3 py-2.5 text-xs">{monthLabel(month)}</td>
              <td className="px-3 py-2.5"><StatusPill tone="border-blue-200 bg-blue-50 text-blue-800">{row.serviceStatus}</StatusPill></td>
              <td className="px-3 py-2.5"><StatusPill>{row.documentStatus}</StatusPill></td><td className="px-3 py-2.5 text-sm">{row.paymentStatus}</td>
            </tr>)}</tbody>
          </table></div>
          <div className="space-y-2 p-2 md:hidden">{visibleRows.map((row) => <button key={row.id} type="button" onClick={() => setSelectedRow(row)} className="w-full rounded-lg border bg-background p-3 text-left">
            <div className="flex items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate text-sm font-semibold">{row.number} · {row.counterparty}</span><span className="block truncate text-xs text-muted-foreground">{row.project}{row.demoContract ? ' · Демо' : ''}</span></span><StatusPill>{row.documentStatus}</StatusPill></div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs"><span>Сумма / месяц: <b>{money(row.amount)}</b></span><span>Период: {monthLabel(month)}</span><span>Оплата: {row.paymentStatus}</span></div>
          </button>)}</div>
        </> : <div className="p-4"><EmptyState title={loaded ? 'Договоров по фильтрам не найдено' : 'Загружаем договоры CRM'}>Здесь отображаются только существующие ежемесячные записи CRM. Примеры не смешиваются с реальными карточками.</EmptyState></div>}
      </Card>

      <WorkspaceDetailSheet open={!!selectedRow} onOpenChange={(open) => { if (!open) setSelectedRow(null); }}
        title={selectedRow ? `${selectedRow.number} · ${selectedRow.counterparty}` : 'Договор'}
        description={selectedRow ? `${selectedRow.project} · ${selectedRow.demoContract ? 'имитация данных 1С' : 'данные договора CRM'}` : undefined}
        status={selectedStatus}
        amount={selectedRow && <><p className="text-xs text-muted-foreground">Ежемесячная сумма</p><p className="mt-1 text-2xl font-semibold tabular-nums">{money(selectedRow.amount)}</p></>}>
        {selectedRow && <>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Договор и расчётный период</h3><dl className="space-y-2 text-xs"><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Срок договора</dt><dd className="text-right font-medium">{selectedRow.period}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Расчётный месяц</dt><dd className="text-right font-medium capitalize">{monthLabel(month)}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Этап обслуживания · CRM</dt><dd className="text-right font-medium">{selectedRow.serviceStatus}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Документы · демо 1С</dt><dd className="text-right font-medium">{selectedRow.documentStatus}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Оплата · демо 1С</dt><dd className="text-right font-medium">{selectedRow.paymentStatus}</dd></div></dl></section>
          {selectedRow.demoContract ? <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">История закрытий · демо-выгрузка 1С</h3><div className="space-y-2">{selectedRow.demoContract.cycles.map((cycle) => <div key={`${selectedRow.id}-${cycle.month}`} className="rounded-md border px-3 py-2 text-xs"><p className="font-medium">{cycle.month}</p><p className="mt-1 text-muted-foreground">Реализация: {cycle.realization} · УПД: {cycle.upd} · Счёт: {cycle.invoice} · Оплата: {cycle.payment}</p></div>)}</div>{selectedRow.demoContract.warning && <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{selectedRow.demoContract.warning}</p>}</section>
            : <><section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Бухгалтерские данные</h3><div className="rounded-md border border-dashed p-3 text-xs"><p className="font-medium">Нет актуальных данных из 1С</p><p className="mt-1 text-muted-foreground">Подключение не настроено; демо-строки в этой таблице служат только примером отображения.</p></div></section>
              {(missing.length > 0 || !selectedRow.cycle) && <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Что проверить в CRM</h3><p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{missing.length ? `В карточке не указано: ${missing.join(', ')}.` : `Для расчётного месяца ${monthLabel(month)} цикл учёта ТО в CRM не найден.`}</p></section>}
              <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">История циклов CRM</h3>{history.length ? <div className="space-y-2">{[...history].sort((a, b) => b.period_year - a.period_year || b.period_month - a.period_month).map((cycle) => <div key={cycle.id} className="rounded-md border px-3 py-2 text-xs"><p className="font-medium">{new Date(cycle.period_year, cycle.period_month - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })}</p><p className="mt-1 text-muted-foreground">Цикл учёта ТО сохранён в CRM.</p></div>)}</div> : <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">Истории циклов CRM пока нет.</p>}</section></>}
          <div className="flex flex-wrap gap-2">
            {selectedRow.projectRecord && <a href={`/monthly?monthly=${encodeURIComponent(selectedRow.projectRecord.id)}`} className="inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium text-primary hover:bg-muted/40">Открыть договор в CRM <ExternalLink size={13} /></a>}
            {selectedRow.projectRecord && canManage && <>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setTaskDialogOpen(true)}>Создать задачу</Button>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => notesRef.current?.scrollIntoView()}>Добавить внутреннюю заметку</Button>
            </>}
          </div>
          {selectedRow.projectRecord && <EntityComments ref={notesRef} entityType="monthly_project" entityId={selectedRow.projectRecord.id} readOnly={!canManage} label="Внутренние заметки" />}
        </>}
      </WorkspaceDetailSheet>
      {selectedRow?.projectRecord && <TaskCreateDialog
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
    </div>
  );
}
