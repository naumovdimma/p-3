import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, FileClock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EntityComments, type EntityCommentsHandle } from '@/components/comments/EntityComments';
import { TaskCreateDialog } from '@/components/tasks/TaskCreateDialog';
import { monthlyManualTasksApi, type MonthlyManualTask } from '@/services/monthly-manual-tasks';
import { demoContracts, demoPayments } from '@/services/finance-workspace-demo';
import { money, monthlyProjectsForClosingMonth, shortDate } from '@/lib/finance-workspace';
import { MONTHLY_COLUMNS, type MonthlyProject, type MonthlyServiceCycle } from '@/types/monthly-project';
import { TASK_STATUS_LABEL } from '@/types/project-tasks';
import type { DemoContract } from '@/types/finance-workspace';
import { useRole } from '@/contexts/RoleContext';
import { EmptyState, QuickFilters, SectionTitle, StatusPill, WorkspaceDetailSheet } from './WorkspacePrimitives';

type Filter = 'all' | 'problems' | 'documents' | 'review' | 'payment';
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
  acceptanceStatus: string;
  paymentStatus: string;
}

const filterOptions = [
  { value: 'all', label: 'Все' },
  { value: 'problems', label: 'Проблемные' },
  { value: 'documents', label: 'Ожидают документов' },
  { value: 'review', label: 'Требуют проверки' },
  { value: 'payment', label: 'Ожидают оплату' },
];

function closingTone(value: string) {
  if (/просроч|ошибка|проверки/i.test(value)) return 'border-rose-200 bg-rose-50 text-rose-700';
  if (/ожида|нет документов/i.test(value)) return 'border-amber-200 bg-amber-50 text-amber-800';
  if (/оплачен|принят|сформированы/i.test(value)) return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  return 'border-slate-200 bg-slate-50 text-slate-700';
}

function acceptanceLabel(value?: string) {
  if (!value || value === '—') return 'Нет данных';
  if (/подписан/i.test(value)) return 'Принят';
  if (/ошибка|не принят/i.test(value)) return 'Требует проверки';
  if (/готов/i.test(value)) return 'Ожидает подписи';
  return 'Нет данных';
}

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

export function ClosingsTab({ month, onMonthChange, monthlyProjects, loaded, focus = null, focusRequestId = 0 }: {
  month: string;
  onMonthChange: (month: string) => void;
  monthlyProjects: MonthlyProject[];
  loaded: boolean;
  focus?: Filter | null;
  focusRequestId?: number;
}) {
  const { role } = useRole();
  const canManage = ['director', 'deputy_director', 'head_manager', 'object_manager', 'admin', 'chief_accountant', 'accountant'].includes(role ?? '');
  const canAssign = ['director', 'deputy_director', 'admin', 'chief_accountant', 'accountant'].includes(role ?? '');
  const [selectedRow, setSelectedRow] = useState<ClosingRow | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [taskList, setTaskList] = useState<{ contractId: string; tasks: MonthlyManualTask[] } | null>(null);
  const [taskListError, setTaskListError] = useState<string | null>(null);
  const [taskReload, setTaskReload] = useState(0);
  const notesRef = useRef<EntityCommentsHandle>(null);
  const contractId = selectedRow?.projectRecord?.id;

  useEffect(() => {
    if (!contractId) return;
    let active = true;
    setTaskListError(null);
    monthlyManualTasksApi.listForContract(contractId).then(tasks => {
      if (active) setTaskList({ contractId, tasks });
    }).catch(() => { if (active) setTaskListError(contractId); });
    const refresh = () => setTaskReload((revision) => revision + 1);
    window.addEventListener('focus', refresh);
    return () => { active = false; window.removeEventListener('focus', refresh); };
  }, [contractId, taskReload]);
  const contractTasks = taskList?.contractId === contractId ? taskList?.tasks : undefined;

  useEffect(() => { if (focus) setFilter(focus); }, [focus, focusRequestId]);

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
        acceptanceStatus: 'Нет данных',
        paymentStatus: 'Нет данных',
      };
    });
  }, [month, monthlyProjects]);

  const demoRows: ClosingRow[] = demoContracts.filter((contract) => contract.calculationMonth === month).map((contract) => {
    const currentCycle = contract.cycles.find((cycle) => cycle.month.toLocaleLowerCase('ru-RU') === monthLabel(month).split(' ')[0]);
    const payment = demoPayments.find((item) => item.contractNo === contract.number && item.type === 'income');
    const documentStatus = contract.status === 'closed' ? 'Документы получены' : contract.status === 'error' ? 'Требует проверки' : contract.status === 'waiting' ? 'Ожидает документов' : 'Нет документов';
    const paymentStatus = payment?.status === 'overdue' ? 'Просрочено' : payment?.status === 'paid' ? 'Оплачено' : payment?.status === 'expected' ? 'Ожидается' : 'Нет данных';
    return {
      id: `demo-${contract.id}`, number: contract.number, counterparty: contract.counterparty,
      project: contract.projectName, amount: contract.monthlyAmount, period: `${shortDate(contract.startDate)} — ${shortDate(contract.endDate)}`,
      serviceStatus: 'Услуга оказана', demoContract: contract,
      documentStatus, acceptanceStatus: acceptanceLabel(currentCycle?.upd), paymentStatus: paymentStatus !== 'Нет данных' ? paymentStatus : currentCycle?.payment ?? 'Нет данных',
    };
  });

  const allRows = [...rows, ...demoRows];
  const isWaitingForDocuments = (row: ClosingRow) => ['Ожидает документов', 'Нет документов'].includes(row.documentStatus);
  const isUnderReview = (row: ClosingRow) => row.documentStatus === 'Требует проверки' || row.acceptanceStatus === 'Требует проверки';
  const isWaitingForPayment = (row: ClosingRow) => ['Просрочено', 'Ожидается', 'Запланировано'].includes(row.paymentStatus);
  const visibleRows = allRows.filter((row) => filter === 'all'
    || (filter === 'documents' && isWaitingForDocuments(row))
    || (filter === 'review' && isUnderReview(row))
    || (filter === 'payment' && isWaitingForPayment(row))
    || (filter === 'problems' && (isWaitingForDocuments(row) || isUnderReview(row) || row.paymentStatus === 'Просрочено' || Boolean(row.projectRecord && !row.cycle))));
  const missing = selectedRow?.projectRecord ? missingDetails(selectedRow.projectRecord) : [];
  const selectedStatus = selectedRow
    ? { label: selectedRow.documentStatus, tone: closingTone(selectedRow.documentStatus) }
    : undefined;
  const history = selectedRow?.projectRecord?.cycles ?? [];

  return (
    <div className="space-y-3">
      <Card className="overflow-hidden shadow-sm shadow-slate-950/[0.02]">
        <div className="space-y-3 border-b border-border/70 p-3 sm:p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><SectionTitle title={`Контроль закрытий · ${monthLabel(month)}`} count={visibleRows.length} /><p className="mt-0.5 text-xs text-muted-foreground">CRM · этап обслуживания <span className="mx-1">/</span> 1С · документы и оплата</p></div>
            <div className="flex items-center gap-2"><label htmlFor="closing-month" className="text-xs font-medium text-muted-foreground">Расчётный месяц</label><Input id="closing-month" type="month" value={month} onChange={(event) => { if (event.target.value) onMonthChange(event.target.value); }} className="h-8 w-[155px] bg-card text-xs" /></div>
          </div>
          <QuickFilters options={filterOptions} value={filter} onChange={(value) => setFilter(value as Filter)} />
        </div>
        {visibleRows.length ? <>
          <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[1060px] table-fixed text-left text-sm">
            <thead className="bg-muted/35 text-muted-foreground"><tr>
              <th className="w-[24%] px-4 py-2.5 text-xs font-medium">Договор и контрагент</th><th className="w-[12%] px-3 py-2.5 text-right text-xs font-medium">Сумма / месяц</th><th className="w-[12%] px-3 py-2.5 text-xs font-medium">Расчётный месяц</th><th className="w-[15%] px-3 py-2.5 text-xs font-medium">Этап CRM</th><th className="w-[14%] px-3 py-2.5 text-xs font-medium">Документы · 1С</th><th className="w-[12%] px-3 py-2.5 text-xs font-medium">Приёмка</th><th className="w-[11%] px-3 py-2.5 text-xs font-medium">Оплата · 1С</th>
            </tr></thead>
            <tbody>{visibleRows.map((row) => <tr key={row.id} tabIndex={0} role="button" onClick={() => setSelectedRow(row)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedRow(row); } }} className="h-[58px] cursor-pointer border-t border-border/60 transition-colors hover:bg-muted/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
              <td className="truncate px-4 py-2.5"><span className="block truncate text-sm font-semibold">{row.number} · {row.counterparty}</span><span className="block truncate text-xs text-muted-foreground">{row.project}</span></td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right text-sm font-semibold tabular-nums">{money(row.amount)}</td><td className="truncate whitespace-nowrap px-3 py-2.5 text-xs">{monthLabel(month)}</td>
              <td className="px-3 py-2.5"><StatusPill tone="border-blue-200 bg-blue-50 text-blue-800">{row.serviceStatus}</StatusPill></td>
              <td className="px-3 py-2.5"><StatusPill tone={closingTone(row.documentStatus)}>{row.documentStatus}</StatusPill></td>
              <td className="px-3 py-2.5"><StatusPill tone={closingTone(row.acceptanceStatus)}>{row.acceptanceStatus}</StatusPill></td>
              <td className="px-3 py-2.5"><StatusPill tone={closingTone(row.paymentStatus)}>{row.paymentStatus}</StatusPill></td>
            </tr>)}</tbody>
          </table></div>
          <div className="space-y-2 p-2 md:hidden">{visibleRows.map((row) => <button key={row.id} type="button" onClick={() => setSelectedRow(row)} className="w-full rounded-xl border border-border/70 bg-background p-3 text-left shadow-sm shadow-slate-950/[0.02]">
            <div className="flex items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate text-sm font-semibold">{row.number} · {row.counterparty}</span><span className="block truncate text-xs text-muted-foreground">{row.project}</span></span><StatusPill tone={closingTone(row.documentStatus)}>{row.documentStatus}</StatusPill></div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs"><span>Сумма / месяц: <b>{money(row.amount)}</b></span><span>Этап CRM: {row.serviceStatus}</span><span>Приёмка: {row.acceptanceStatus}</span><span>Оплата: {row.paymentStatus}</span></div>
          </button>)}</div>
        </> : <div className="p-3 sm:p-4"><EmptyState title={loaded ? 'Договоров по фильтру нет' : 'Загружаем договоры CRM'} compact icon={FileClock} action={<Button variant="outline" size="sm" className="h-8" onClick={() => setFilter('all')}>{filter === 'all' ? 'Показать реестр' : 'Сбросить фильтр'}</Button>}>Попробуйте другой фильтр или расчётный месяц.</EmptyState></div>}
      </Card>

      <WorkspaceDetailSheet open={!!selectedRow} onOpenChange={(open) => {
        if (!open) {
          setSelectedRow(null);
          setTaskDialogOpen(false);
          setTaskList(null);
        }
      }}
        title={selectedRow ? `${selectedRow.number} · ${selectedRow.counterparty}` : 'Договор'}
        description={selectedRow ? `${selectedRow.project} · ${selectedRow.demoContract ? 'сценарий 1С' : 'договор CRM'}` : undefined}
        status={selectedStatus}
        amount={selectedRow && <><p className="text-xs text-muted-foreground">Ежемесячная сумма</p><p className="mt-1 text-2xl font-semibold tabular-nums">{money(selectedRow.amount)}</p></>}>
        {selectedRow && <>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Контроль периода</h3><dl className="space-y-2 text-xs"><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Срок договора</dt><dd className="text-right font-medium">{selectedRow.period}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Расчётный месяц</dt><dd className="text-right font-medium capitalize">{monthLabel(month)}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Этап обслуживания · CRM</dt><dd className="text-right font-medium">{selectedRow.serviceStatus}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Документы · 1С</dt><dd className="text-right font-medium">{selectedRow.documentStatus}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Приёмка документов</dt><dd className="text-right font-medium">{selectedRow.acceptanceStatus}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Оплата · 1С</dt><dd className="text-right font-medium">{selectedRow.paymentStatus}</dd></div></dl></section>
          {selectedRow.demoContract ? <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">История закрытий · 1С</h3><div className="space-y-2">{selectedRow.demoContract.cycles.map((cycle) => <div key={`${selectedRow.id}-${cycle.month}`} className="rounded-md border px-3 py-2 text-xs"><p className="font-medium">{cycle.month}</p><p className="mt-1 text-muted-foreground">Реализация: {cycle.realization} · УПД: {cycle.upd} · Счёт: {cycle.invoice} · Оплата: {cycle.payment}</p></div>)}</div>{selectedRow.demoContract.warning && <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{selectedRow.demoContract.warning}</p>}</section>
            : <><section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Бухгалтерские данные</h3><p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">Фактические документы и оплаты пока не получены.</p></section>
              {(missing.length > 0 || !selectedRow.cycle) && <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Что проверить в CRM</h3><p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{missing.length ? `В карточке не указано: ${missing.join(', ')}.` : `Для расчётного месяца ${monthLabel(month)} цикл учёта ТО в CRM не найден.`}</p></section>}
              <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">История циклов CRM</h3>{history.length ? <div className="space-y-2">{[...history].sort((a, b) => b.period_year - a.period_year || b.period_month - a.period_month).map((cycle) => <div key={cycle.id} className="rounded-md border px-3 py-2 text-xs"><p className="font-medium">{new Date(cycle.period_year, cycle.period_month - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })}</p><p className="mt-1 text-muted-foreground">Цикл учёта ТО сохранён в CRM.</p></div>)}</div> : <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">Истории циклов CRM пока нет.</p>}</section></>}
          <div className="flex flex-wrap gap-2">
            {selectedRow.projectRecord && <a href={`/monthly?monthly=${encodeURIComponent(selectedRow.projectRecord.id)}`} className="inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium text-primary hover:bg-muted/40">Открыть договор в CRM <ExternalLink size={13} /></a>}
            {selectedRow.projectRecord && canManage && <>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => notesRef.current?.scrollIntoView()}>Добавить внутреннюю заметку</Button>
            </>}
          </div>
          {contractId && <section aria-label="Задачи по договору">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Задачи по договору</h3>
              {canAssign && <Button variant="outline" size="sm" onClick={() => setTaskDialogOpen(true)}>Создать задачу</Button>}
            </div>
            {taskListError === contractId ? (
              <p className="mt-2 text-sm text-muted-foreground" role="alert">
                Не удалось обновить задачи.{' '}
                <button type="button" className="text-primary underline" onClick={() => setTaskReload((revision) => revision + 1)}>Повторить</button>
              </p>
            ) : !contractTasks ? (
              <p className="mt-2 text-sm text-muted-foreground" role="status">Загружаем задачи…</p>
            ) : !contractTasks.length ? (
              <p className="mt-2 text-sm text-muted-foreground">По этому договору пока нет задач.</p>
            ) : null}
            {!!contractTasks?.length && <ul className="mt-2 space-y-2">
              {contractTasks.map(task => <li key={task.id} className="flex items-start justify-between gap-2 rounded-md border p-2 text-xs">
                <div className="min-w-0">
                  <a className="break-words font-medium text-primary hover:underline" href={`/tasks?task=${encodeURIComponent(task.id)}`}>{task.title}</a>
                  <p className="mt-1 text-muted-foreground">
                    {task.assignee_name || task.assignee_role}
                    {task.deadline && ` · до ${shortDate(task.deadline)}`}
                  </p>
                </div>
                <StatusPill>{TASK_STATUS_LABEL[task.status]}</StatusPill>
              </li>)}
            </ul>}
          </section>}
          {selectedRow.projectRecord && <EntityComments ref={notesRef} entityType="monthly_project" entityId={selectedRow.projectRecord.id} readOnly={!canManage} label="Внутренние заметки" />}
        </>}
      </WorkspaceDetailSheet>
      {selectedRow?.projectRecord && canAssign && <TaskCreateDialog
        open={taskDialogOpen}
        onOpenChange={setTaskDialogOpen}
        contextTitle={selectedRow.projectRecord.title}
        defaultStage={selectedRow.projectRecord.status}
        fromContract
        onSubmit={async (task) => {
          if (!contractId || !task.assignee_employee_id || !task.deadline) throw new Error('Не заполнены данные задачи');
          const created = await monthlyManualTasksApi.assignFromContract({
            monthly_project_id: contractId,
            title: task.title,
            description: task.description,
            assignee_employee_id: task.assignee_employee_id,
            priority: task.priority,
            deadline: task.deadline,
          });
          setTaskList((previous) => ({
            contractId,
            tasks: [created, ...(previous?.contractId === contractId ? previous.tasks : [])],
          }));
          setTaskReload((revision) => revision + 1);
        }}
      />}
    </div>
  );
}
