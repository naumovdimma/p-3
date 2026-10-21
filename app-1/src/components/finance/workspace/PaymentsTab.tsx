import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { demoPayments } from '@/services/finance-workspace-demo';
import { inPeriod, money, paymentStatusLabels, pillTone, shortDate } from '@/lib/finance-workspace';
import type { DemoPayment, PaymentType, PeriodRange } from '@/types/finance-workspace';
import { EmptyState, QuickFilters, SectionTitle, StatStrip, StatusPill, WorkspaceDetailSheet } from './WorkspacePrimitives';
import { FinancePlansSection } from './FinancePlansSection';

type QuickFilter = 'all' | 'awaiting' | 'overdue' | 'paid';
type Focus = 'overdue' | 'payouts' | null;
const initialForm = { counterparty: '', amount: '', date: '', type: 'income' as PaymentType, projectName: '', purpose: '' };
const quickOptions = [
  { value: 'all', label: 'Все операции' },
  { value: 'awaiting', label: 'Ожидают оплаты' },
  { value: 'overdue', label: 'Просроченные' },
  { value: 'paid', label: 'Выполненные' },
];

export function PaymentsTab({ period, focus = null, focusRequestId = 0 }: { period: PeriodRange; focus?: Focus; focusRequestId?: number }) {
  const [payments, setPayments] = useState(demoPayments);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('all');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [selected, setSelected] = useState<DemoPayment | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ ...initialForm, date: new Date().toISOString().slice(0, 10) });

  useEffect(() => {
    if (focus === 'overdue') { setQuickFilter('overdue'); setTypeFilter('income'); }
    if (focus === 'payouts') { setQuickFilter('awaiting'); setTypeFilter('expense'); }
  }, [focus, focusRequestId]);

  const rows = useMemo(() => payments.filter((payment) => {
    const search = `${payment.counterparty} ${payment.contractNo} ${payment.projectName} ${payment.purpose}`.toLowerCase();
    const matchesQuick = quickFilter === 'all'
      || (quickFilter === 'awaiting' && ['expected', 'scheduled'].includes(payment.status))
      || (quickFilter === 'overdue' && payment.status === 'overdue')
      || (quickFilter === 'paid' && payment.status === 'paid');
    return inPeriod(payment.date, period) && (!query || search.includes(query.toLowerCase()))
      && (typeFilter === 'all' || payment.type === typeFilter)
      && (projectFilter === 'all' || payment.projectName === projectFilter) && matchesQuick;
  }), [payments, period, query, typeFilter, projectFilter, quickFilter]);

  const totals = useMemo(() => ({
    expected: rows.filter((p) => p.type === 'income' && ['expected', 'scheduled', 'overdue'].includes(p.status)).reduce((sum, p) => sum + p.amount, 0),
    paid: rows.filter((p) => p.type === 'income' && p.status === 'paid').reduce((sum, p) => sum + p.amount, 0),
    due: rows.filter((p) => p.type === 'expense' && ['scheduled', 'expected'].includes(p.status)).reduce((sum, p) => sum + p.amount, 0),
    overdue: rows.filter((p) => p.type === 'income' && p.status === 'overdue').reduce((sum, p) => sum + p.amount, 0),
  }), [rows]);

  const submitPayment = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const amount = Number(form.amount);
    if (!form.counterparty.trim() || !form.projectName.trim() || !form.purpose.trim() || !Number.isFinite(amount) || amount <= 0) {
      toast.error('Заполните поля и укажите сумму больше нуля.');
      return;
    }
    const payment: DemoPayment = {
      id: `PAY-DEMO-${Date.now()}`, date: form.date, type: form.type, counterparty: form.counterparty.trim(),
      projectName: form.projectName.trim(), contractNo: 'Новый план · демо', purpose: form.purpose.trim(), amount,
      status: form.type === 'income' ? 'expected' : 'scheduled', source: 'Демо', documents: [],
      history: [{ date: new Date().toISOString().slice(0, 10), text: 'Создано в локальной демонстрации; не сохранено в CRM или 1С' }],
    };
    setPayments((current) => [payment, ...current]);
    setSelected(payment);
    setCreateOpen(false);
    setForm({ ...initialForm, date: new Date().toISOString().slice(0, 10) });
    toast.success('Плановый платёж добавлен только в демонстрационный экран.');
  };

  const setQuick = (value: string) => {
    setQuickFilter(value as QuickFilter);
    if (value !== 'awaiting') setTypeFilter('all');
  };
  const amountLabel = selected ? `${selected.type === 'income' ? '+' : '−'}${money(selected.amount)}` : '';
  const projectLink = selected?.projectId ? `/?project=${encodeURIComponent(selected.projectId)}` : undefined;

  return (
    <div className="space-y-3">
      <FinancePlansSection period={period} focus={focus} focusRequestId={focusRequestId} />

      <StatStrip items={[
        { label: 'Ожидают поступления', value: money(totals.expected), tone: 'green' },
        { label: 'Поступило', value: money(totals.paid), tone: 'green' },
        { label: 'Ближайшие выплаты', value: money(totals.due), tone: 'amber' },
        { label: 'Просроченная дебиторка', value: money(totals.overdue), tone: totals.overdue ? 'red' : undefined },
      ]} />

      <Card className="overflow-hidden">
        <div className="space-y-3 border-b p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionTitle title="Демо-сценарии платежей" count={rows.length} action={<Button size="sm" className="h-8 gap-1.5" onClick={() => setCreateOpen(true)}><Plus size={15} />Добавить демо</Button>} />
          </div>
          <QuickFilters options={quickOptions} value={quickFilter} onChange={setQuick} />
          <div className="flex flex-wrap items-center gap-2 rounded-md bg-muted/20 p-2">
            <div className="relative min-w-[220px] flex-1 sm:max-w-sm"><Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск по контрагенту, проекту или договору" className="h-8 bg-card pl-8 text-xs" /></div>
            <Select value={typeFilter} onValueChange={setTypeFilter}><SelectTrigger aria-label="Тип платежа" className="h-8 w-[140px] bg-card text-xs"><SelectValue placeholder="Тип" /></SelectTrigger><SelectContent><SelectItem value="all">Все типы</SelectItem><SelectItem value="income">Поступление</SelectItem><SelectItem value="expense">Расход</SelectItem></SelectContent></Select>
            <Select value={projectFilter} onValueChange={setProjectFilter}><SelectTrigger aria-label="Проект" className="h-8 w-[180px] bg-card text-xs"><SelectValue placeholder="Проект" /></SelectTrigger><SelectContent><SelectItem value="all">Все проекты</SelectItem>{[...new Set(payments.map((p) => p.projectName))].map((project) => <SelectItem key={project} value={project}>{project}</SelectItem>)}</SelectContent></Select>
          </div>
        </div>

        {rows.length ? <>
          <div className="hidden md:block">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="bg-muted/60 text-muted-foreground"><tr>
                <th className="w-[100px] px-3 py-2.5 font-medium">Дата</th>
                <th className="w-[29%] px-3 py-2.5 font-medium">Контрагент / назначение</th>
                <th className="w-[25%] px-3 py-2.5 font-medium">Проект / договор</th>
                <th className="w-[145px] px-3 py-2.5 text-right font-medium">Сумма</th>
                <th className="w-[145px] px-3 py-2.5 font-medium">Статус</th>
              </tr></thead>
              <tbody>{rows.map((payment) => <tr key={payment.id} tabIndex={0} role="button" onClick={() => setSelected(payment)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setSelected(payment); }} className="h-12 cursor-pointer border-t hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
                <td className="whitespace-nowrap px-3 py-2.5">{shortDate(payment.date)}</td>
                <td className="truncate px-3 py-2.5"><span className="block truncate font-medium">{payment.counterparty}</span><span className="block truncate text-xs text-muted-foreground">{payment.purpose}</span></td>
                <td className="truncate px-3 py-2.5"><span className="block truncate">{payment.projectName}</span><span className="block truncate text-xs text-muted-foreground">{payment.contractNo}</span></td>
                <td className={`whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums ${payment.type === 'income' ? 'text-emerald-700' : payment.status === 'overdue' ? 'text-red-700' : 'text-foreground'}`}>{payment.type === 'income' ? '+' : '−'}{money(payment.amount)}</td>
                <td className="px-3 py-2.5"><StatusPill tone={pillTone(payment.status)}>{paymentStatusLabels[payment.status]}</StatusPill></td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="space-y-2 p-2 md:hidden">{rows.map((payment) => <button key={payment.id} type="button" onClick={() => setSelected(payment)} className="w-full rounded-lg border bg-background p-3 text-left">
            <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-sm font-semibold">{payment.counterparty}</p><p className="mt-0.5 truncate text-xs text-muted-foreground">{payment.projectName} · {payment.contractNo}</p></div><StatusPill tone={pillTone(payment.status)}>{paymentStatusLabels[payment.status]}</StatusPill></div>
            <div className="mt-3 flex items-end justify-between gap-2"><span className="text-xs text-muted-foreground">{shortDate(payment.date)} · {payment.type === 'income' ? 'Поступление' : 'Расход'}</span><span className={`whitespace-nowrap text-sm font-semibold tabular-nums ${payment.type === 'income' ? 'text-emerald-700' : ''}`}>{payment.type === 'income' ? '+' : '−'}{money(payment.amount)}</span></div>
          </button>)}</div>
        </> : <div className="p-4"><EmptyState title="Платежей по выбранным условиям нет">Измените период или снимите часть фильтров. Здесь отображаются демонстрационные записи.</EmptyState></div>}
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader><DialogTitle>Демо-платёж</DialogTitle><DialogDescription>Запись останется только в этом демонстрационном экране и исчезнет после перезагрузки. Чтобы сохранить CRM-план, используйте отдельный список выше.</DialogDescription></DialogHeader>
          <form onSubmit={submitPayment} className="space-y-3">
            <label className="block text-xs font-medium">Контрагент<Input required className="mt-1" value={form.counterparty} onChange={(e) => setForm({ ...form, counterparty: e.target.value })} placeholder="Название организации" /></label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium">Сумма, ₽<Input required type="number" min="1" className="mt-1" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></label>
              <label className="block text-xs font-medium">Плановая дата<Input required type="date" className="mt-1" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium">Тип платежа<Select value={form.type} onValueChange={(value) => setForm({ ...form, type: value as PaymentType })}><SelectTrigger className="mt-1"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="income">Поступление</SelectItem><SelectItem value="expense">Расход</SelectItem></SelectContent></Select></label>
              <label className="block text-xs font-medium">Проект<Input required className="mt-1" value={form.projectName} onChange={(e) => setForm({ ...form, projectName: e.target.value })} placeholder="Связанный проект" /></label>
            </div>
            <label className="block text-xs font-medium">Назначение<Input required className="mt-1" value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} placeholder="За что платёж" /></label>
            <DialogFooter><Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Отмена</Button><Button type="submit">Добавить демо-пример</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <WorkspaceDetailSheet open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}
        title={selected ? `${selected.counterparty}` : 'Платёж'}
        description={selected ? `${selected.id} · демонстрационная операция` : undefined}
        status={selected ? { label: paymentStatusLabels[selected.status], tone: pillTone(selected.status) } : undefined}
        amount={selected && <><p className="text-xs text-muted-foreground">{selected.type === 'income' ? 'Поступление' : 'Расход'}</p><p className={`mt-1 text-2xl font-semibold tabular-nums ${selected.type === 'income' ? 'text-emerald-700' : ''}`}>{amountLabel}</p></>}>
        {selected && <>
          <DetailGroup title="Основная информация" rows={[["Назначение", selected.purpose], ["Плановая дата", shortDate(selected.date)], ["Фактическая дата", selected.actualDate ? shortDate(selected.actualDate) : 'Не указана']]} />
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Связанные записи</h3><div className="space-y-2 rounded-md border p-3 text-xs">
            <p><span className="text-muted-foreground">Проект: </span>{projectLink ? <a href={projectLink} className="font-medium text-primary hover:underline">{selected.projectName}</a> : <span className="font-medium">{selected.projectName}</span>}</p>
            <p><span className="text-muted-foreground">Договор: </span>{selected.contractNo}</p>
            <p><span className="text-muted-foreground">Документы: </span>{selected.documents.length ? selected.documents.join(', ') : 'Нет вложений в примере'}</p>
            <p className="pt-1 text-xs text-muted-foreground">Источник: {selected.source} · 1С не подключена</p>
          </div></section>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">История изменений</h3><ol className="space-y-3 border-l pl-4">{selected.history.map((item) => <li key={`${item.date}-${item.text}`} className="relative text-xs"><span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full bg-primary" /><span className="font-medium">{shortDate(item.date)}</span><p className="mt-0.5 text-muted-foreground">{item.text}</p></li>)}</ol></section>
        </>}
      </WorkspaceDetailSheet>
    </div>
  );
}

function DetailGroup({ title, rows }: { title: string; rows: [string, string][] }) {
  return <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3><dl className="space-y-2">{rows.map(([key, value]) => <div key={key} className="flex justify-between gap-4 text-xs"><dt className="shrink-0 text-muted-foreground">{key}</dt><dd className="text-right font-medium">{value}</dd></div>)}</dl></section>;
}
