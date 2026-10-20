import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckSquare, ClipboardList, RefreshCw, Square } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { demoContracts } from '@/services/finance-workspace-demo';
import { monthlyApi, subscribeMonthly } from '@/services/monthly-projects';
import { closingStatusLabels, money, pillTone } from '@/lib/finance-workspace';
import type { DemoContract } from '@/types/finance-workspace';
import type { MonthlyProject } from '@/types/monthly-project';
import { EmptyState, SectionTitle, StatStrip, StatusPill } from './WorkspacePrimitives';

type ResultKind = 'success' | 'review' | 'error';
interface SimulatedResult { kind: ResultKind; message: string; }

const toneForResult: Record<ResultKind, string> = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  review: 'border-amber-200 bg-amber-50 text-amber-800',
  error: 'border-red-200 bg-red-50 text-red-800',
};

export function ClosingsTab() {
  const [monthlyProjects, setMonthlyProjects] = useState<MonthlyProject[]>(() => monthlyApi.list());
  const [monthlyLoaded, setMonthlyLoaded] = useState(false);
  const [contracts, setContracts] = useState(demoContracts);
  const [month, setMonth] = useState('2026-10');
  const [selectedIds, setSelectedIds] = useState<string[]>(demoContracts.filter((contract) => contract.status !== 'closed').map((contract) => contract.id));
  const [selectedContract, setSelectedContract] = useState<DemoContract | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [results, setResults] = useState<Record<string, SimulatedResult>>({});

  useEffect(() => {
    let active = true;
    const sync = () => { if (active) setMonthlyProjects(monthlyApi.list()); };
    const unsubscribe = subscribeMonthly(sync);
    void monthlyApi.refresh().finally(() => {
      if (active) {
        setMonthlyProjects(monthlyApi.list());
        setMonthlyLoaded(true);
      }
    });
    return () => { active = false; unsubscribe(); };
  }, []);

  const metrics = useMemo(() => ({
    recurring: contracts.length,
    needsClosing: contracts.filter((item) => ['ready', 'waiting', 'error'].includes(item.status)).length,
    closed: contracts.filter((item) => item.status === 'closed').length,
    issue: contracts.filter((item) => item.status === 'error').length,
  }), [contracts]);
  const selectedContracts = contracts.filter((item) => selectedIds.includes(item.id));
  const selectedTotal = selectedContracts.reduce((sum, item) => sum + item.monthlyAmount, 0);
  const selectableCount = contracts.filter((item) => item.status !== 'closed').length;
  const allSelectableSelected = selectableCount > 0 && selectedIds.length === selectableCount;

  const setAll = () => {
    const candidates = contracts.filter((item) => item.status !== 'closed').map((item) => item.id);
    setSelectedIds(selectedIds.length === candidates.length ? [] : candidates);
  };

  const toggle = (id: string) => setSelectedIds((items) => items.includes(id) ? items.filter((item) => item !== id) : [...items, id]);

  const startSimulation = () => {
    const nextResults: Record<string, SimulatedResult> = {};
    selectedContracts.forEach((contract, index) => {
      if (contract.warning || contract.status === 'error') nextResults[contract.id] = { kind: 'error', message: 'Ошибка данных — требуется ручная проверка' };
      else if (index === 0) nextResults[contract.id] = { kind: 'success', message: 'Демо-пакет подготовлен (не отправлен в 1С)' };
      else nextResults[contract.id] = { kind: 'review', message: 'Смоделировано; ожидает проверки бухгалтера' };
    });
    setResults((current) => ({ ...current, ...nextResults }));
    setContracts((current) => current.map((contract) => {
      const result = nextResults[contract.id];
      if (!result || result.kind === 'error') return contract;
      return { ...contract, status: 'documents' };
    }));
    toast.success('Показаны результаты демонстрационного сценария. Документы в 1С не формировались.');
  };

  const retryErrors = () => {
    setResults((current) => {
      const next = { ...current };
      Object.entries(current).forEach(([id, result]) => {
        if (result.kind === 'error') next[id] = { kind: 'error', message: 'Повторная демо-проверка: исходные реквизиты всё ещё требуют исправления' };
      });
      return next;
    });
    toast.info('Повторная проверка завершена в демо-режиме; ошибки данных не скрыты.');
  };

  return (
    <div className="space-y-4">
      <StatStrip items={[
        { label: 'Договоров с ежемесячным закрытием · демо', value: String(metrics.recurring) },
        { label: 'Требуют закрытия в текущем месяце · демо', value: String(metrics.needsClosing), tone: 'amber' },
        { label: 'Закрыто за текущий месяц · демо', value: String(metrics.closed), tone: 'green' },
        { label: 'С ошибками · демо', value: String(metrics.issue), tone: metrics.issue ? 'red' : undefined },
      ]} />
      <MonthlyContractLinks projects={monthlyProjects} loaded={monthlyLoaded} month={month} />
      <Card className="overflow-hidden">
        <div className="space-y-3 border-b p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><SectionTitle title="Демонстрационные договоры и закрытия" count={contracts.length} /><p className="mt-1 text-[10px] text-muted-foreground">Ниже — изолированные сценарии для оценки пакетной обработки; реальные карточки ТО отображаются выше.</p></div>
            <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={setAll}>{allSelectableSelected ? <CheckSquare size={14} /> : <Square size={14} />}{allSelectableSelected ? 'Снять выбор' : 'Выбрать все примеры'}</Button><Button size="sm" className="h-8 gap-1.5" disabled={!selectedIds.length} onClick={() => setConfirmOpen(true)}><ClipboardList size={14} />Смоделировать закрытия</Button></div>
          </div>
          <div className="flex flex-wrap items-center gap-2"><label className="text-xs text-muted-foreground" htmlFor="closing-month">Расчётный месяц</label><Input id="closing-month" type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="h-9 w-[165px] text-xs" /><span className="text-xs text-muted-foreground">Отметьте записи и запустите только демонстрацию пакетного процесса.</span></div>
        </div>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[1020px] text-left text-xs">
            <thead className="bg-muted/60 text-muted-foreground"><tr><th className="w-10 px-3 py-2.5"><input type="checkbox" aria-label="Выбрать все доступные договоры" checked={selectedIds.length > 0 && selectedIds.length === contracts.filter((c) => c.status !== 'closed').length} onChange={setAll} /></th>{['Номер договора', 'Контрагент', 'Вид услуги', 'Период договора', 'Ежемесячная сумма', 'Расчётный месяц', 'Статус закрытия', 'Документы', 'Действия'].map((label) => <th key={label} className="px-3 py-2.5 font-medium">{label}</th>)}</tr></thead>
            <tbody>{contracts.map((contract) => <tr key={contract.id} className="border-t hover:bg-muted/30">
              <td className="px-3 py-3"><input type="checkbox" aria-label={`Выбрать ${contract.number}`} disabled={contract.status === 'closed'} checked={selectedIds.includes(contract.id)} onChange={() => toggle(contract.id)} /></td>
              <td className="px-3 py-3 font-medium">{contract.number}<span className="block font-normal text-[10px] text-muted-foreground">{contract.projectName}</span></td>
              <td className="px-3 py-3">{contract.counterparty}</td><td className="px-3 py-3">{contract.service}</td><td className="whitespace-nowrap px-3 py-3">{new Date(`${contract.startDate}T12:00:00`).toLocaleDateString('ru-RU', { month: 'short', year: 'numeric' })} — {new Date(`${contract.endDate}T12:00:00`).toLocaleDateString('ru-RU', { month: 'short', year: 'numeric' })}</td>
              <td className="px-3 py-3 font-medium tabular-nums">{money(contract.monthlyAmount)}</td><td className="px-3 py-3">{month || contract.calculationMonth}</td><td className="px-3 py-3"><StatusPill tone={pillTone(contract.status)}>{closingStatusLabels[contract.status]}</StatusPill>{contract.warning && <span className="mt-1 block max-w-48 text-[10px] text-red-700">{contract.warning}</span>}</td>
              <td className="px-3 py-3">{contract.documentSummary}</td><td className="px-3 py-3"><Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setSelectedContract(contract)}>История</Button></td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="space-y-2 p-2 md:hidden">{contracts.map((contract) => <div key={contract.id} className="rounded-lg border bg-background p-3"><div className="flex items-start justify-between gap-2"><label className="flex min-w-0 items-start gap-2"><input className="mt-1" type="checkbox" aria-label={`Выбрать ${contract.number}`} disabled={contract.status === 'closed'} checked={selectedIds.includes(contract.id)} onChange={() => toggle(contract.id)} /><span className="min-w-0"><span className="block text-sm font-semibold">{contract.number}</span><span className="block text-xs text-muted-foreground">{contract.counterparty} · {contract.projectName}</span></span></label><StatusPill tone={pillTone(contract.status)}>{closingStatusLabels[contract.status]}</StatusPill></div><div className="mt-3 grid grid-cols-2 gap-2 text-xs"><span>Услуга: {contract.service}</span><span>Расчётный месяц: {month}</span><span>Договор: {contract.startDate} — {contract.endDate}</span><span>Сумма: <b>{money(contract.monthlyAmount)}</b></span><span className="col-span-2 text-muted-foreground">Документы: {contract.documentSummary}</span></div>{contract.warning && <p className="mt-2 text-xs text-red-700">{contract.warning}</p>}<Button variant="outline" size="sm" className="mt-3 h-8 w-full" onClick={() => setSelectedContract(contract)}>Открыть историю закрытий</Button></div>)}</div>
        {!contracts.length && <div className="p-4"><EmptyState title="Демонстрационных сценариев нет">Реальные карточки ТО показаны в отдельном блоке выше и не изменяются этими действиями.</EmptyState></div>}
        {Object.keys(results).length > 0 && <div className="border-t p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-semibold">Результаты демо-пакета</p><p className="text-xs text-muted-foreground">Это локальная симуляция; ни один документ не передан в 1С.</p></div>{Object.values(results).some((result) => result.kind === 'error') && <Button variant="outline" size="sm" onClick={retryErrors} className="h-8 gap-1.5"><RefreshCw size={14} />Повторить неуспешные проверки</Button>}</div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{Object.entries(results).map(([id, result]) => {
            const contract = contracts.find((item) => item.id === id);
            return <div key={id} className={`rounded-md border px-3 py-2 text-xs ${toneForResult[result.kind]}`}><p className="font-semibold">{contract?.number ?? id}</p><p className="mt-0.5">{result.message}</p></div>;
          })}</div>
        </div>}
      </Card>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader><DialogTitle>Демонстрация пакетного закрытия</DialogTitle><DialogDescription>Это только сценарий интерфейса. Реальных запросов в 1С и создания бухгалтерских документов не будет.</DialogDescription></DialogHeader>
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3"><div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Расчётный месяц</p><p className="mt-1 font-semibold">{month}</p></div><div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Выбрано договоров / сумма</p><p className="mt-1 font-semibold">{selectedContracts.length} · {money(selectedTotal)}</p></div></div>
            <div><p className="mb-2 text-xs font-semibold">Документы в демонстрационном пакете</p><p className="rounded-md bg-muted/50 p-3 text-xs">Реализация · УПД · счёт на оплату</p></div>
            <div><p className="mb-2 text-xs font-semibold">Состав пакета</p><ul className="max-h-36 space-y-1 overflow-auto text-xs text-muted-foreground">{selectedContracts.map((contract) => <li key={contract.id} className="flex justify-between gap-3"><span>{contract.number} · {contract.counterparty}{contract.warning ? ' — требует проверки' : ''}</span><span className="shrink-0">{money(contract.monthlyAmount)}</span></li>)}</ul></div>
            {selectedContracts.some((contract) => contract.warning) && <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><AlertTriangle size={16} className="shrink-0" />Есть примеры с неполными реквизитами. Они останутся с ошибкой в результатах.</div>}
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setConfirmOpen(false)}>Отмена</Button><Button onClick={() => { startSimulation(); setConfirmOpen(false); }}>Смоделировать пакет</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Sheet open={!!selectedContract} onOpenChange={(open) => { if (!open) setSelectedContract(null); }}>
        <SheetContent className="w-[min(560px,94vw)] overflow-y-auto">
          {selectedContract && <><SheetHeader className="pr-8 text-left"><SheetTitle>{selectedContract.number}</SheetTitle><SheetDescription>{selectedContract.counterparty} · {selectedContract.service} · демо-данные</SheetDescription></SheetHeader>
            <div className="mt-5 space-y-4"><div className="grid grid-cols-2 gap-2 text-xs"><div className="rounded-md border p-3"><p className="text-muted-foreground">Проект</p><p className="mt-1 font-medium">{selectedContract.projectName}</p></div><div className="rounded-md border p-3"><p className="text-muted-foreground">Ежемесячно</p><p className="mt-1 font-medium">{money(selectedContract.monthlyAmount)}</p></div></div>
              {selectedContract.warning && <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">{selectedContract.warning}</div>}
              <div><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">История закрытий · примеры</h3><div className="overflow-x-auto rounded-md border"><table className="w-full min-w-[470px] text-left text-[11px]"><thead className="bg-muted/60"><tr>{['Месяц', 'Реализация', 'УПД', 'Счёт', 'Оплата'].map((label) => <th key={label} className="px-2 py-2 font-medium">{label}</th>)}</tr></thead><tbody>{selectedContract.cycles.map((cycle) => <tr key={cycle.month} className="border-t"><td className="px-2 py-2 font-medium">{cycle.month}</td>{[cycle.realization, cycle.upd, cycle.invoice, cycle.payment].map((value, index) => <td key={`${cycle.month}-${index}`} className="px-2 py-2"><StatusPill tone={value === '—' || value.startsWith('Не') || value.startsWith('Ошибка') ? pillTone('error') : value === 'Оплачен' || value === 'Подписан' || value === 'Сформирована' ? pillTone('paid') : pillTone('expected')}>{value}</StatusPill></td>)}</tr>)}</tbody></table></div></div>
              <p className="text-[11px] text-muted-foreground">Ссылки на реальные бухгалтерские документы появятся после интеграции. Сейчас карточка содержит только тестовые статусы.</p>
            </div>
          </>}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function MonthlyContractLinks({ projects, loaded, month }: { projects: MonthlyProject[]; loaded: boolean; month: string }) {
  const [year, monthNumber] = month.split('-').map(Number);
  const serviceName = (project: MonthlyProject) => [
    project.services.apu && 'АПС', project.services.rspi && 'РСПИ', project.services.fire && 'Пожаротушение', project.services.channels && 'Каналы',
  ].filter(Boolean).join(', ') || (project.is_channel_only ? 'Каналы связи' : 'Ежемесячное обслуживание');
  const cycleState = (project: MonthlyProject) => {
    const cycle = project.cycles.find((item) => item.period_year === year && item.period_month === monthNumber);
    if (!cycle) return { docs: 'Цикл не создан', payment: '—' };
    return { docs: cycle.docs_generated ? 'Документы сформированы' : 'Документы ожидаются', payment: cycle.paid ? 'Оплачен' : 'Ожидает оплаты' };
  };

  return <Card className="overflow-hidden">
    <div className="border-b p-3"><SectionTitle title="Ежемесячные услуги CRM" count={loaded ? projects.length : undefined} /><p className="mt-1 text-[11px] text-muted-foreground">Существующие договоры и циклы только для просмотра. Карточки не копируются и открываются в разделе «Ежемесячные услуги».</p></div>
    {!loaded && <div className="p-3 text-xs text-muted-foreground">Загрузка списка договоров из CRM…</div>}
    {loaded && projects.length === 0 && <div className="p-3 text-xs text-muted-foreground">Нет данных о ежемесячных услугах или список пока недоступен. Проверьте основной раздел «Ежемесячные услуги».</div>}
    {projects.length > 0 && <>
      <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[760px] text-left text-xs"><thead className="bg-muted/60 text-muted-foreground"><tr>{['Карточка ТО', 'Контрагент', 'Услуги', 'Период договора', 'Тариф / месяц', 'Цикл выбранного месяца', 'Документы / оплата', ''].map((label) => <th key={label} className="px-3 py-2.5 font-medium">{label}</th>)}</tr></thead><tbody>{projects.map((project) => {
      const cycle = cycleState(project);
      return <tr key={project.id} className="border-t hover:bg-muted/30"><td className="px-3 py-2.5 font-medium">{project.request_number}<span className="block font-normal text-[10px] text-muted-foreground">{project.title}</span></td><td className="px-3 py-2.5">{project.client_name}</td><td className="px-3 py-2.5">{serviceName(project)}</td><td className="whitespace-nowrap px-3 py-2.5">{project.contract_start_date} — {project.contract_end_date}</td><td className="px-3 py-2.5 tabular-nums">{money(project.monthly_amount)}</td><td className="px-3 py-2.5">{cycle.docs}</td><td className="px-3 py-2.5">{cycle.payment}</td><td className="px-3 py-2.5"><a href={`/monthly?monthly=${encodeURIComponent(project.id)}`} className="whitespace-nowrap text-primary hover:underline">Открыть карточку</a></td></tr>;
      })}</tbody></table></div>
      <div className="space-y-2 p-2 md:hidden">{projects.map((project) => { const cycle = cycleState(project); return <div key={project.id} className="rounded-lg border bg-background p-3"><div><p className="text-sm font-semibold">{project.request_number} · {project.title}</p><p className="text-xs text-muted-foreground">{project.client_name}</p></div><div className="mt-2 grid grid-cols-2 gap-2 text-xs"><span>Услуги: {serviceName(project)}</span><span>Тариф: {money(project.monthly_amount)}</span><span className="col-span-2">Период: {project.contract_start_date} — {project.contract_end_date}</span><span>Цикл: {cycle.docs}</span><span>Оплата: {cycle.payment}</span></div><a href={`/monthly?monthly=${encodeURIComponent(project.id)}`} className="mt-3 inline-flex min-h-8 items-center text-xs font-medium text-primary hover:underline">Открыть карточку ТО</a></div>; })}</div>
    </>}
  </Card>;
}
