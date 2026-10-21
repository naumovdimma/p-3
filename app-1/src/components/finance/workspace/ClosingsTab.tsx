import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckSquare, ClipboardList, ExternalLink, Square } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { demoContracts } from '@/services/finance-workspace-demo';
import { monthlyApi, subscribeMonthly } from '@/services/monthly-projects';
import { closingStatusLabels, money, monthlyProjectsForClosingMonth, pillTone, shortDate } from '@/lib/finance-workspace';
import type { ClosingStatus, DemoContract } from '@/types/finance-workspace';
import type { MonthlyProject, MonthlyServiceCycle } from '@/types/monthly-project';
import { EmptyState, QuickFilters, SectionTitle, StatStrip, StatusPill, WorkspaceDetailSheet } from './WorkspacePrimitives';

type Filter = 'all' | 'needs' | 'errors' | 'closed';
type RowStatus = ClosingStatus | 'review';
interface ClosingRow {
  id: string;
  source: 'crm' | 'demo';
  number: string;
  counterparty: string;
  project: string;
  amount: number;
  period: string;
  status: RowStatus;
  documents: string;
  nextAction: string;
  monthlyProject?: MonthlyProject;
  cycle?: MonthlyServiceCycle;
  demoContract?: DemoContract;
}
interface BatchResult { id: string; label: string; ready: boolean; message: string; }

const filterOptions = [
  { value: 'all', label: 'Все' }, { value: 'needs', label: 'Требуют закрытия' },
  { value: 'errors', label: 'Ошибки' }, { value: 'closed', label: 'Закрыты' },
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

function realStatus(project: MonthlyProject, cycle?: MonthlyServiceCycle): RowStatus {
  if (cycle?.docs_generated && cycle.paid) return 'closed';
  if (cycle?.docs_generated) return 'documents';
  if (cycle?.paid) return 'review';
  if (missingDetails(project).length) return 'review';
  return cycle ? 'ready' : 'waiting';
}

function statusLabel(status: RowStatus, source: ClosingRow['source']) {
  if (status === 'documents' && source === 'crm') return 'Документы готовы';
  if (status === 'review') return 'Требует проверки';
  return closingStatusLabels[status as ClosingStatus];
}

export function ClosingsTab({ month: initialMonth, focus = false, focusRequestId = 0 }: { month: string; focus?: boolean; focusRequestId?: number }) {
  const [month, setMonth] = useState(initialMonth);
  const [monthlyProjects, setMonthlyProjects] = useState<MonthlyProject[]>(() => monthlyApi.list());
  const [loaded, setLoaded] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedRow, setSelectedRow] = useState<ClosingRow | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [results, setResults] = useState<BatchResult[]>([]);

  useEffect(() => setMonth(initialMonth), [initialMonth]);
  useEffect(() => { if (focus) setFilter('needs'); }, [focus, focusRequestId]);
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
    const crmRows: ClosingRow[] = monthlyProjectsForClosingMonth(monthlyProjects, month).map((project) => {
      const cycle = project.cycles.find((item) => item.period_year === year && item.period_month === monthNumber);
      const status = realStatus(project, cycle);
      const missing = missingDetails(project);
      const docs = cycle?.docs_generated ? 'Акт / УПД сформированы' : 'Акт / УПД ожидаются';
      const nextAction = missing.length ? `Проверьте: ${missing.join(', ')}` : !cycle ? 'Проверьте или создайте цикл в карточке ТО' : !cycle.docs_generated ? 'Проверьте готовность акта / УПД в карточке ТО' : cycle.paid ? 'Закрытие выполнено в CRM' : 'Проверьте оплату и документы';
      return {
        id: `crm-${project.id}`, source: 'crm', number: project.request_number, counterparty: project.client_name,
        project: project.title, amount: cycle?.amount ?? project.monthly_amount, period: projectPeriod(project), status,
        documents: docs, nextAction, monthlyProject: project, cycle,
      };
    });
    const demoRows: ClosingRow[] = demoContracts.filter((contract) => contract.calculationMonth === month).map((contract) => ({
      id: `demo-${contract.id}`, source: 'demo', number: contract.number, counterparty: contract.counterparty,
      project: contract.projectName, amount: contract.monthlyAmount,
      period: `${shortDate(contract.startDate)} — ${shortDate(contract.endDate)}`, status: contract.status,
      documents: contract.documentSummary, nextAction: contract.warning || (contract.status === 'closed' ? 'Закрытие отмечено в сценарии' : 'Проверить комплект документов'), demoContract: contract,
    }));
    return [...crmRows, ...demoRows];
  }, [month, monthlyProjects]);

  const filteredRows = useMemo(() => rows.filter((row) => filter === 'all'
    || (filter === 'needs' && ['waiting', 'ready', 'documents'].includes(row.status))
    || (filter === 'errors' && ['error', 'review'].includes(row.status))
    || (filter === 'closed' && row.status === 'closed')), [rows, filter]);
  const metrics = {
    total: rows.length,
    ready: rows.filter((row) => row.status === 'ready').length,
    closed: rows.filter((row) => row.status === 'closed').length,
    review: rows.filter((row) => ['error', 'review'].includes(row.status)).length,
  };
  const selectedRows = rows.filter((row) => selectedIds.includes(row.id));
  const selectableRows = filteredRows.filter((row) => row.status !== 'closed');
  const allSelected = selectableRows.length > 0 && selectableRows.every((row) => selectedIds.includes(row.id));
  const selectedTotal = selectedRows.reduce((sum, row) => sum + row.amount, 0);

  const toggleAll = () => setSelectedIds((current) => allSelected
    ? current.filter((id) => !selectableRows.some((row) => row.id === id))
    : [...new Set([...current, ...selectableRows.map((row) => row.id)])]);
  const toggleRow = (id: string) => setSelectedIds((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);

  const runReadinessCheck = () => {
    const nextResults = selectedRows.map((row) => {
      const missing = row.monthlyProject ? missingDetails(row.monthlyProject) : [];
      const blocked = Boolean(row.demoContract?.warning || missing.length || row.status === 'error');
      const alreadyGenerated = row.source === 'crm' && Boolean(row.cycle?.docs_generated);
      const message = blocked ? row.demoContract?.warning || `Нужно проверить реквизиты: ${missing.join(', ')}`
        : alreadyGenerated ? 'Документы уже отмечены как сформированные в CRM; повторное создание не выполнялось.'
          : 'Проверка пройдена в демонстрационном режиме; документы не создавались.';
      return { id: row.id, label: `${row.number} · ${row.counterparty}`, ready: !blocked, message };
    });
    setResults(nextResults);
    setConfirmOpen(false);
    toast.info('Проверка завершена. Реальные документы и бухгалтерские операции не выполнялись.');
  };

  const selectedAmount = selectedRow ? <><p className="text-[11px] text-muted-foreground">Ежемесячная сумма · {selectedRow.source === 'demo' ? 'демо' : 'из CRM'}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{money(selectedRow.amount)}</p></> : undefined;
  const selectedStatus = selectedRow ? { label: statusLabel(selectedRow.status, selectedRow.source), tone: pillTone(selectedRow.status) } : undefined;
  const selectedHistory = selectedRow?.monthlyProject?.cycles ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2"><label htmlFor="closing-month" className="text-xs font-medium">Расчётный месяц</label><Input id="closing-month" type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="h-8 w-[155px] bg-card text-xs" /></div>
        <span className="text-[11px] text-muted-foreground">CRM-записи не изменяются; демонстрационные суммы не являются фактическими.</span>
      </div>
      <StatStrip items={[
        { label: 'Договоров', value: String(metrics.total) },
        { label: 'Готово к закрытию', value: String(metrics.ready), tone: 'green' },
        { label: 'Закрыто', value: String(metrics.closed), tone: 'green' },
        { label: 'Требуют проверки', value: String(metrics.review), tone: metrics.review ? 'red' : undefined },
      ]} />

      <Card className="overflow-hidden">
        <div className="space-y-3 border-b p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionTitle title={`Закрытия · ${monthLabel(month)}`} count={filteredRows.length} action={<Button size="sm" className="h-8 gap-1.5" disabled={!selectedIds.length} onClick={() => setConfirmOpen(true)}><ClipboardList size={14} />Сформировать закрытия{selectedIds.length ? ` · ${selectedIds.length}` : ''}</Button>} />
          </div>
          <QuickFilters options={filterOptions} value={filter} onChange={(value) => setFilter(value as Filter)} />
        </div>
        {filteredRows.length ? <>
          <div className="hidden md:block"><table className="w-full table-fixed text-left text-xs">
            <thead className="bg-muted/60 text-muted-foreground"><tr>
              <th className="w-10 px-3 py-2.5"><input type="checkbox" aria-label="Выбрать все доступные договоры" checked={allSelected} onChange={toggleAll} /></th>
              <th className="w-[30%] px-3 py-2.5 font-medium">Договор и контрагент</th><th className="w-[130px] px-3 py-2.5 text-right font-medium">Сумма / месяц</th><th className="w-[175px] px-3 py-2.5 font-medium">Период</th><th className="w-[145px] px-3 py-2.5 font-medium">Статус закрытия</th><th className="px-3 py-2.5 font-medium">Документы</th><th className="w-[90px] px-3 py-2.5 font-medium">Действия</th>
            </tr></thead>
            <tbody>{filteredRows.map((row) => <tr key={row.id} className="h-12 border-t hover:bg-muted/30">
              <td className="px-3 py-2.5"><input type="checkbox" aria-label={`Выбрать ${row.number}`} disabled={row.status === 'closed'} checked={selectedIds.includes(row.id)} onChange={() => toggleRow(row.id)} /></td>
              <td className="truncate px-3 py-2.5"><span className="block truncate font-medium">{row.number} · {row.counterparty}</span><span className="block truncate text-[10px] text-muted-foreground">{row.project} · {row.source === 'demo' ? 'Демо' : 'CRM'}</span></td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums">{money(row.amount)}</td><td className="truncate whitespace-nowrap px-3 py-2.5 text-[11px]">{row.period}</td>
              <td className="px-3 py-2.5"><StatusPill tone={pillTone(row.status)}>{statusLabel(row.status, row.source)}</StatusPill></td><td className="truncate px-3 py-2.5 text-[11px]" title={row.documents}>{row.documents}</td>
              <td className="px-3 py-2.5"><Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setSelectedRow(row)}>Детали</Button></td>
            </tr>)}</tbody>
          </table></div>
          <div className="space-y-2 p-2 md:hidden">{filteredRows.map((row) => <article key={row.id} className="rounded-lg border bg-background p-3">
            <div className="flex items-start justify-between gap-2"><label className="flex min-w-0 items-start gap-2"><input className="mt-1" type="checkbox" aria-label={`Выбрать ${row.number}`} disabled={row.status === 'closed'} checked={selectedIds.includes(row.id)} onChange={() => toggleRow(row.id)} /><span className="min-w-0"><span className="block truncate text-sm font-semibold">{row.number} · {row.counterparty}</span><span className="block truncate text-xs text-muted-foreground">{row.project} · {row.source === 'demo' ? 'Демо' : 'CRM'}</span></span></label><StatusPill tone={pillTone(row.status)}>{statusLabel(row.status, row.source)}</StatusPill></div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs"><span>Сумма: <b>{money(row.amount)}</b></span><span>Период: {row.period.slice(0, 7)}</span><span className="col-span-2 truncate text-muted-foreground">Документы: {row.documents}</span></div><Button variant="outline" size="sm" className="mt-3 h-8 w-full" onClick={() => setSelectedRow(row)}>Открыть детали и историю</Button>
          </article>)}</div>
        </> : <div className="p-4"><EmptyState title={loaded ? 'Договоров по фильтрам не найдено' : 'Загружаем договоры CRM'}>Тестовые сценарии остаются доступны в общем списке и отмечены меткой «Демо».</EmptyState></div>}
      </Card>

      {results.length > 0 && <Card className="p-3"><div className="mb-2"><h3 className="text-sm font-semibold">Результат проверки готовности</h3><p className="text-[11px] text-muted-foreground">Локальный сценарий; документы не создавались и в 1С не отправлялись.</p></div><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{results.map((result) => <div key={result.id} className={`rounded-md border p-3 text-xs ${result.ready ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-900'}`}><p className="font-semibold">{result.label}</p><p className="mt-1">{result.message}</p></div>)}</div></Card>}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>Проверка готовности закрытий</DialogTitle><DialogDescription>Перед запуском проверьте документы и реквизиты. Сейчас это только просмотр; бухгалтерские документы не создаются.</DialogDescription></DialogHeader>
          <div className="grid grid-cols-2 gap-2 text-xs"><div className="rounded-md border p-3"><p className="text-muted-foreground">Расчётный месяц</p><p className="mt-1 font-semibold capitalize">{monthLabel(month)}</p></div><div className="rounded-md border p-3"><p className="text-muted-foreground">Выбрано / сумма примеров</p><p className="mt-1 font-semibold">{selectedRows.length} · {money(selectedTotal)}</p></div></div>
          <div className="space-y-2">{selectedRows.map((row) => {
            const missing = row.monthlyProject ? missingDetails(row.monthlyProject) : [];
            return <div key={row.id} className="rounded-md border p-3 text-xs"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{row.number} · {row.counterparty}</p><p className="mt-0.5 text-muted-foreground">{row.source === 'demo' ? 'Демо-сценарий' : 'Существующая запись CRM'}</p></div><StatusPill tone={pillTone(row.status)}>{statusLabel(row.status, row.source)}</StatusPill></div><div className="mt-2 flex items-start gap-2"><ClipboardList size={14} className="mt-0.5 shrink-0 text-muted-foreground" /><p><b>Документы:</b> {row.source === 'demo' ? 'реализация, УПД, счёт (пример)' : 'акт / УПД цикла ТО; проверка в CRM'} · {row.documents}</p></div>{(row.demoContract?.warning || missing.length > 0) && <p className="mt-2 flex gap-2 text-amber-800"><AlertTriangle size={14} className="shrink-0" />{row.demoContract?.warning || `Проверьте реквизиты: ${missing.join(', ')}`}</p>}<p className="mt-2 text-muted-foreground">Следующее действие: {row.nextAction}</p></div>;
          })}</div>
          <DialogFooter><Button variant="outline" onClick={() => setConfirmOpen(false)}>Отмена</Button><Button onClick={runReadinessCheck}>Проверить и показать результат</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <WorkspaceDetailSheet open={!!selectedRow} onOpenChange={(open) => { if (!open) setSelectedRow(null); }}
        title={selectedRow ? `${selectedRow.number} · ${selectedRow.counterparty}` : 'Договор'}
        description={selectedRow ? `${selectedRow.project} · ${selectedRow.source === 'demo' ? 'демо-сценарий' : 'существующая карточка CRM'}` : undefined}
        status={selectedStatus} amount={selectedAmount}>
        {selectedRow && <>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Период и комплект закрытия</h3><dl className="space-y-2 text-xs"><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Договор</dt><dd className="text-right font-medium">{selectedRow.period}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Документы</dt><dd className="text-right font-medium">{selectedRow.documents}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Дальнейшее действие</dt><dd className="max-w-[65%] text-right font-medium">{selectedRow.nextAction}</dd></div></dl></section>
          {selectedRow.monthlyProject && <>
            <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Реквизиты CRM</h3><dl className="space-y-2 text-xs">{[["ИНН", selectedRow.monthlyProject.client_inn || 'Не указан'], ["БИК", selectedRow.monthlyProject.client_bik || 'Не указан'], ["Расчётный счёт", selectedRow.monthlyProject.client_account || 'Не указан']].map(([key, value]) => <div key={key} className="flex justify-between gap-4"><dt className="text-muted-foreground">{key}</dt><dd className="text-right font-medium">{value}</dd></div>)}</dl></section>
            <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">История закрытий по месяцам</h3>{selectedHistory.length ? <div className="space-y-2">{[...selectedHistory].sort((a, b) => b.period_year - a.period_year || b.period_month - a.period_month).map((cycle) => <div key={cycle.id} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-xs"><span className="font-medium">{new Date(cycle.period_year, cycle.period_month - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })}</span><span className="text-right text-muted-foreground">{cycle.docs_generated ? 'Акт / УПД сформированы' : 'Документы ожидаются'} · {cycle.paid ? 'Оплачено' : 'Не оплачено'}</span></div>)}</div> : <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">Истории ежемесячных циклов пока нет.</p>}</section>
            <a href={`/monthly?monthly=${encodeURIComponent(selectedRow.monthlyProject.id)}`} className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">Открыть исходную карточку ТО <ExternalLink size={13} /></a>
          </>}
          {selectedRow.demoContract && <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">История закрытий по месяцам · пример</h3><div className="space-y-2">{selectedRow.demoContract.cycles.map((cycle) => <div key={cycle.month} className="rounded-md border p-3 text-xs"><p className="font-medium">{cycle.month}</p><p className="mt-1 text-muted-foreground">Реализация: {cycle.realization} · УПД: {cycle.upd} · Счёт: {cycle.invoice} · Оплата: {cycle.payment}</p></div>)}</div>{selectedRow.demoContract.warning && <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{selectedRow.demoContract.warning}</p>}</section>}
        </>}
      </WorkspaceDetailSheet>
    </div>
  );
}
