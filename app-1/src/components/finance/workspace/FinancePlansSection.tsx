import { useEffect, useMemo, useState } from 'react';
import { Ban, CircleDollarSign, ListFilter, Pencil, Plus, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { financePlansApi, type FinancePlanInput, type FinancePlanRecord } from '@/services/finance-plans';
import type { PeriodRange } from '@/types/finance-workspace';
import { money, paymentStatusLabels, shortDate } from '@/lib/finance-workspace';
import { EmptyState, QuickFilters, SectionTitle, StatusPill, WorkspaceDetailSheet } from './WorkspacePrimitives';

type PlanFilter = 'all' | 'awaiting' | 'overdue' | 'cancelled';
type PlanViewStatus = 'scheduled' | 'expected' | 'overdue' | 'cancelled';
const filters = [
  { value: 'all', label: 'Все' },
  { value: 'awaiting', label: 'Ожидаются' },
  { value: 'overdue', label: 'Просрочены' },
  { value: 'cancelled', label: 'Отменены' },
];
const blankForm: FinancePlanInput = {
  direction: 'income', counterparty: '', purpose: '', projectName: '', contractNo: '', amount: 0, plannedDate: '',
};

function viewStatus(plan: FinancePlanRecord): PlanViewStatus {
  if (plan.status === 'cancelled') return 'cancelled';
  if (plan.plannedDate < new Date().toISOString().slice(0, 10)) return 'overdue';
  return plan.direction === 'income' ? 'expected' : 'scheduled';
}

export function FinancePlansSection({ period, focus = null, focusRequestId = 0, createRequestId, onPlansChanged }: {
  period: PeriodRange;
  focus?: 'overdue' | 'payouts' | null;
  focusRequestId?: number;
  createRequestId: number;
  onPlansChanged?: () => void;
}) {
  const [plans, setPlans] = useState<FinancePlanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [loadRequestId, setLoadRequestId] = useState(0);
  const [query, setQuery] = useState('');
  const [direction, setDirection] = useState('all');
  const [filter, setFilter] = useState<PlanFilter>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<FinancePlanRecord | null>(null);
  const [selected, setSelected] = useState<FinancePlanRecord | null>(null);
  const [form, setForm] = useState<FinancePlanInput>(blankForm);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    financePlansApi.list(period.start, period.end).then((rows) => {
      if (active) setPlans(rows);
    }).catch(() => {
      if (active) setLoadError(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [period.start, period.end, loadRequestId]);

  useEffect(() => {
    if (focus === 'overdue') setFilter('overdue');
    if (focus === 'payouts') { setFilter('awaiting'); setDirection('expense'); }
  }, [focus, focusRequestId]);

  const rows = useMemo(() => plans.filter((plan) => {
    const status = viewStatus(plan);
    const text = `${plan.counterparty} ${plan.purpose} ${plan.projectName} ${plan.contractNo}`.toLowerCase();
    return (!query || text.includes(query.toLowerCase()))
      && (direction === 'all' || plan.direction === direction)
      && (filter === 'all'
        || (filter === 'awaiting' && ['expected', 'scheduled'].includes(status))
        || (filter === 'overdue' && status === 'overdue')
        || (filter === 'cancelled' && status === 'cancelled'));
  }), [plans, query, direction, filter]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...blankForm, plannedDate: new Date().toISOString().slice(0, 10) });
    setFormOpen(true);
  };

  useEffect(() => {
    if (!createRequestId) return;
    setEditing(null);
    setForm({ ...blankForm, plannedDate: new Date().toISOString().slice(0, 10) });
    setFormOpen(true);
  }, [createRequestId]);

  const openEdit = (plan: FinancePlanRecord) => {
    setEditing(plan);
    setForm({
      direction: plan.direction, counterparty: plan.counterparty, purpose: plan.purpose,
      projectName: plan.projectName, contractNo: plan.contractNo, amount: plan.amount, plannedDate: plan.plannedDate,
    });
    setFormOpen(true);
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.counterparty.trim() || !form.purpose.trim() || !form.projectName.trim() || !form.plannedDate || !Number.isFinite(Number(form.amount)) || Number(form.amount) <= 0) {
      toast.error('Заполните поля и укажите сумму больше нуля.');
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, amount: Number(form.amount) };
      const saved = editing ? await financePlansApi.update(editing.id, payload) : await financePlansApi.create(payload);
      setPlans((current) => [saved, ...current.filter((plan) => plan.id !== saved.id)]);
      onPlansChanged?.();
      setSelected(saved);
      setFormOpen(false);
      toast.success('План сохранён в CRM. В 1С ничего не передавалось.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Не удалось сохранить план в CRM.');
    } finally {
      setSaving(false);
    }
  };

  const cancel = async (plan: FinancePlanRecord) => {
    try {
      const saved = await financePlansApi.cancel(plan.id);
      setPlans((current) => current.map((item) => item.id === saved.id ? saved : item));
      if (selected?.id === saved.id) setSelected(saved);
      onPlansChanged?.();
      toast.success('План отменён в CRM. Запись сохранена в истории.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Не удалось отменить план.');
    }
  };

  const statusFor = (plan: FinancePlanRecord) => {
    const status = viewStatus(plan);
    return status === 'cancelled' ? paymentStatusLabels.cancelled : paymentStatusLabels[status];
  };

  return (
    <div className="space-y-3">
      <Card className="overflow-hidden">
        <div className="space-y-3 border-b p-3">
          <SectionTitle title="Плановые операции CRM" count={rows.length} action={<Button size="sm" className="h-8 gap-1.5" onClick={openCreate}><Plus size={15} />Добавить плановый платёж</Button>} />
          <p className="text-xs text-muted-foreground">План CRM · отдельно от бухгалтерского факта</p>
          <QuickFilters options={filters} value={filter} onChange={(value) => setFilter(value as PlanFilter)} />
          <div className="flex flex-wrap gap-2 rounded-md bg-muted/20 p-2">
            <div className="relative min-w-[220px] flex-1 sm:max-w-sm"><Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск по контрагенту, проекту или договору" className="h-8 bg-card pl-8 text-xs" /></div>
            <Select value={direction} onValueChange={setDirection}><SelectTrigger aria-label="Тип плановой операции" className="h-8 w-[160px] bg-card text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Все направления</SelectItem><SelectItem value="income">Поступление</SelectItem><SelectItem value="expense">Расход</SelectItem></SelectContent></Select>
          </div>
        </div>
        {loading ? <p className="p-4 text-xs text-muted-foreground">Загружаем планы CRM…</p>
          : loadError ? <div className="p-4"><EmptyState title="Не удалось загрузить планы CRM" compact icon={RefreshCw} action={<Button variant="outline" size="sm" className="h-8" onClick={() => setLoadRequestId((current) => current + 1)}>Повторить</Button>}>Сохранённые записи не изменены.</EmptyState></div>
            : rows.length ? <>
              <div className="hidden overflow-hidden md:block"><table className="w-full table-fixed text-left text-sm">
                <thead className="bg-muted/60 text-muted-foreground"><tr><th className="w-[100px] px-3 py-2.5 font-medium">Дата</th><th className="w-[30%] px-3 py-2.5 font-medium">Контрагент / назначение</th><th className="w-[25%] px-3 py-2.5 font-medium">Проект / договор</th><th className="w-[145px] px-3 py-2.5 text-right font-medium">Сумма</th><th className="w-[145px] px-3 py-2.5 font-medium">Статус</th><th className="w-[96px] px-3 py-2.5">Действия</th></tr></thead>
                <tbody>{rows.map((plan) => <tr key={plan.id} className="h-12 border-t hover:bg-muted/30">
                  <td className="whitespace-nowrap px-3 py-2.5">{shortDate(plan.plannedDate)}</td>
                  <td className="truncate px-3 py-2.5"><button type="button" className="block w-full truncate text-left font-medium hover:underline" onClick={() => setSelected(plan)}>{plan.counterparty}</button><span className="block truncate text-xs text-muted-foreground">{plan.purpose}</span></td>
                  <td className="truncate px-3 py-2.5"><span className="block truncate">{plan.projectName}</span><span className="block truncate text-xs text-muted-foreground">{plan.contractNo || 'Договор не указан'}</span></td>
                  <td className={`whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums ${plan.direction === 'income' ? 'text-emerald-700' : ''}`}>{plan.direction === 'income' ? '+' : '−'}{money(plan.amount)}</td>
                  <td className="px-3 py-2.5"><StatusPill tone={viewStatus(plan) === 'overdue' ? 'border-red-200 bg-red-50 text-red-700' : undefined}>{statusFor(plan)}</StatusPill></td>
                  <td className="px-3 py-2.5"><div className="flex gap-1"><Button variant="ghost" size="icon" aria-label={`Изменить план ${plan.counterparty}`} disabled={plan.status === 'cancelled'} onClick={() => openEdit(plan)}><Pencil size={14} /></Button><Button variant="ghost" size="icon" aria-label={`Отменить план ${plan.counterparty}`} disabled={plan.status === 'cancelled'} onClick={() => cancel(plan)}><Ban size={14} /></Button></div></td>
                </tr>)}</tbody>
              </table></div>
              <div className="space-y-2 p-2 md:hidden">{rows.map((plan) => <article key={plan.id} className="rounded-lg border bg-background p-3"><button type="button" className="block w-full text-left" onClick={() => setSelected(plan)}><div className="flex items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate text-sm font-semibold">{plan.counterparty}</span><span className="block truncate text-xs text-muted-foreground">{plan.projectName} · {plan.contractNo || 'Договор не указан'}</span></span><StatusPill tone={viewStatus(plan) === 'overdue' ? 'border-red-200 bg-red-50 text-red-700' : undefined}>{statusFor(plan)}</StatusPill></div><div className="mt-3 flex justify-between gap-2 text-xs"><span className="text-muted-foreground">{shortDate(plan.plannedDate)} · {plan.source}</span><b className="tabular-nums">{plan.direction === 'income' ? '+' : '−'}{money(plan.amount)}</b></div></button><div className="mt-2 flex gap-2"><Button variant="outline" size="sm" className="h-8 flex-1" disabled={plan.status === 'cancelled'} onClick={() => openEdit(plan)}>Изменить</Button><Button variant="outline" size="sm" className="h-8 flex-1" disabled={plan.status === 'cancelled'} onClick={() => cancel(plan)}>Отменить</Button></div></article>)}</div>
            </>
              : <div className="p-3 sm:p-4"><EmptyState
                title={plans.length ? 'По выбранным условиям записей нет' : 'Плановых операций пока нет'}
                compact
                icon={plans.length ? ListFilter : CircleDollarSign}
                action={plans.length
                  ? <Button variant="outline" size="sm" className="h-8" onClick={() => { setQuery(''); setDirection('all'); setFilter('all'); }}>Сбросить фильтры</Button>
                  : <Button size="sm" className="h-8 gap-1.5" onClick={openCreate}><Plus size={14} />Добавить плановый платёж</Button>}
              >
                {plans.length ? 'Измените фильтр или запрос.' : 'Запланируйте поступление или выплату в CRM.'}
              </EmptyState></div>}
      </Card>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader><DialogTitle>{editing ? 'Изменить план CRM' : 'Новый план CRM'}</DialogTitle><DialogDescription>Плановая операция сохранится в CRM и не создаст бухгалтерский документ в 1С.</DialogDescription></DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <label className="block text-xs font-medium">Контрагент<Input required className="mt-1" placeholder="Название контрагента" value={form.counterparty} onChange={(event) => setForm({ ...form, counterparty: event.target.value })} /></label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><label className="block text-xs font-medium">Сумма, ₽<Input required type="number" min="0.01" step="0.01" className="mt-1" value={form.amount || ''} onChange={(event) => setForm({ ...form, amount: Number(event.target.value) })} /></label><label className="block text-xs font-medium">Плановая дата<Input required type="date" className="mt-1" value={form.plannedDate} onChange={(event) => setForm({ ...form, plannedDate: event.target.value })} /></label></div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><label className="block text-xs font-medium">Направление<Select value={form.direction} onValueChange={(value) => setForm({ ...form, direction: value as FinancePlanInput['direction'] })}><SelectTrigger className="mt-1"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="income">Поступление</SelectItem><SelectItem value="expense">Расход</SelectItem></SelectContent></Select></label><label className="block text-xs font-medium">Проект<Input required className="mt-1" placeholder="Связанный проект CRM" value={form.projectName} onChange={(event) => setForm({ ...form, projectName: event.target.value })} /></label></div>
            <label className="block text-xs font-medium">Договор, если известен<Input className="mt-1" value={form.contractNo} onChange={(event) => setForm({ ...form, contractNo: event.target.value })} /></label>
            <label className="block text-xs font-medium">Назначение<Input required className="mt-1" placeholder="За что планируется оплата" value={form.purpose} onChange={(event) => setForm({ ...form, purpose: event.target.value })} /></label>
            <DialogFooter><Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Отмена</Button><Button type="submit" disabled={saving}>{saving ? 'Сохраняем…' : editing ? 'Сохранить изменения' : 'Сохранить план'}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <WorkspaceDetailSheet open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }} title={selected?.counterparty ?? 'План CRM'} description={selected ? `${selected.source} · только план, не факт из 1С` : undefined} status={selected ? { label: statusFor(selected), tone: viewStatus(selected) === 'overdue' ? 'border-red-200 bg-red-50 text-red-700' : undefined } : undefined} amount={selected && <><p className="text-xs text-muted-foreground">{selected.direction === 'income' ? 'Плановое поступление' : 'Плановый расход'}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{money(selected.amount)}</p></>}>
        {selected && <section className="space-y-2 text-xs"><p><span className="text-muted-foreground">Назначение: </span>{selected.purpose}</p><p><span className="text-muted-foreground">Плановая дата: </span>{shortDate(selected.plannedDate)}</p><p><span className="text-muted-foreground">Проект / договор: </span>{selected.projectName} · {selected.contractNo || 'не указан'}</p><p><span className="text-muted-foreground">Источник: </span>CRM</p><p className="rounded-md border border-dashed p-2 text-muted-foreground">Фактическая дата и связь с операцией 1С недоступны, поскольку интеграция не подключена.</p></section>}
      </WorkspaceDetailSheet>
    </div>
  );
}
