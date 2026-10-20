import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CalendarClock, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { demoPayments } from '@/services/finance-workspace-demo';
import { inPeriod, money, paymentStatusLabels, pillTone, shortDate } from '@/lib/finance-workspace';
import type { DemoPayment, PaymentType, PeriodRange } from '@/types/finance-workspace';
import { EmptyState, SectionTitle, StatStrip, StatusPill } from './WorkspacePrimitives';

const initialForm = { counterparty: '', amount: '', date: '2026-10-31', type: 'income' as PaymentType, projectName: '', purpose: '' };

export function PaymentsTab({ period }: { period: PeriodRange }) {
  const [payments, setPayments] = useState(demoPayments);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('all');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [selected, setSelected] = useState<DemoPayment | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(initialForm);

  const rows = useMemo(() => payments.filter((payment) => {
    const search = `${payment.counterparty} ${payment.contractNo} ${payment.projectName} ${payment.purpose}`.toLowerCase();
    return inPeriod(payment.date, period)
      && (!query || search.includes(query.toLowerCase()))
      && (typeFilter === 'all' || payment.type === typeFilter)
      && (statusFilter === 'all' || payment.status === statusFilter)
      && (projectFilter === 'all' || payment.projectName === projectFilter)
      && (!overdueOnly || (payment.type === 'income' && payment.status === 'overdue'));
  }), [payments, period, query, typeFilter, statusFilter, projectFilter, overdueOnly]);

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
    setForm(initialForm);
    toast.success('Плановый платёж добавлен только в демонстрационный экран.');
  };

  return (
    <div className="space-y-4">
      <StatStrip items={[
        { label: 'Ожидается поступлений · демо', value: money(totals.expected), tone: 'green' },
        { label: 'Поступило за период · демо', value: money(totals.paid), tone: 'green' },
        { label: 'Предстоящие выплаты · демо', value: money(totals.due), tone: 'amber' },
        { label: 'Просроченная дебиторка · демо', value: money(totals.overdue), tone: totals.overdue ? 'red' : undefined },
      ]} />

      <Card className="overflow-hidden">
        <div className="space-y-3 border-b p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionTitle title="Реестр платежей" count={rows.length} action={<Button size="sm" className="h-8 gap-1.5" onClick={() => setCreateOpen(true)}><Plus size={15} />Плановый платёж</Button>} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 sm:max-w-sm"><Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Контрагент, договор или проект" className="h-9 pl-8 text-xs" /></div>
            <Select value={typeFilter} onValueChange={setTypeFilter}><SelectTrigger className="h-9 w-[138px] text-xs"><SelectValue placeholder="Тип" /></SelectTrigger><SelectContent><SelectItem value="all">Все типы</SelectItem><SelectItem value="income">Поступление</SelectItem><SelectItem value="expense">Расход</SelectItem></SelectContent></Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger className="h-9 w-[145px] text-xs"><SelectValue placeholder="Статус" /></SelectTrigger><SelectContent><SelectItem value="all">Все статусы</SelectItem>{Object.entries(paymentStatusLabels).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent></Select>
            <Select value={projectFilter} onValueChange={setProjectFilter}><SelectTrigger className="h-9 w-[180px] text-xs"><SelectValue placeholder="Проект" /></SelectTrigger><SelectContent><SelectItem value="all">Все проекты</SelectItem>{[...new Set(payments.map((p) => p.projectName))].map((project) => <SelectItem key={project} value={project}>{project}</SelectItem>)}</SelectContent></Select>
            <Button variant={overdueOnly ? 'default' : 'outline'} size="sm" className="h-9 gap-1.5 text-xs" onClick={() => setOverdueOnly((value) => !value)}><CalendarClock size={14} />Просроченные</Button>
          </div>
        </div>

        {rows.length ? <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[980px] text-left text-xs">
              <thead className="bg-muted/60 text-muted-foreground"><tr>{['Дата', 'Тип', 'Контрагент', 'Проект / договор', 'Назначение', 'Сумма', 'Статус', 'Источник'].map((label) => <th key={label} className="px-3 py-2.5 font-medium">{label}</th>)}</tr></thead>
              <tbody>{rows.map((payment) => <tr key={payment.id} tabIndex={0} role="button" onClick={() => setSelected(payment)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setSelected(payment); }} className="cursor-pointer border-t hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
                <td className="whitespace-nowrap px-3 py-3">{shortDate(payment.date)}</td>
                <td className="px-3 py-3"><span className="inline-flex items-center gap-1">{payment.type === 'income' ? <ArrowDownLeft size={14} className="text-emerald-700" /> : <ArrowUpRight size={14} className="text-orange-700" />}{payment.type === 'income' ? 'Поступление' : 'Расход'}</span></td>
                <td className="px-3 py-3 font-medium">{payment.counterparty}</td><td className="px-3 py-3">{payment.projectName}<span className="block text-[10px] text-muted-foreground">{payment.contractNo}</span></td>
                <td className="max-w-[210px] truncate px-3 py-3">{payment.purpose}</td><td className="whitespace-nowrap px-3 py-3 font-semibold tabular-nums">{money(payment.amount)}</td>
                <td className="px-3 py-3"><StatusPill tone={pillTone(payment.status)}>{paymentStatusLabels[payment.status]}</StatusPill></td><td className="px-3 py-3 text-muted-foreground">Демо</td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="space-y-2 p-2 md:hidden">{rows.map((payment) => <button key={payment.id} type="button" onClick={() => setSelected(payment)} className="w-full rounded-lg border bg-background p-3 text-left">
            <div className="flex items-start justify-between gap-2"><div><p className="text-sm font-semibold">{payment.counterparty}</p><p className="mt-0.5 text-xs text-muted-foreground">{payment.projectName} · {payment.contractNo}</p></div><StatusPill tone={pillTone(payment.status)}>{paymentStatusLabels[payment.status]}</StatusPill></div>
            <div className="mt-3 flex items-end justify-between gap-2"><span className="text-xs text-muted-foreground">{shortDate(payment.date)} · {payment.type === 'income' ? 'Поступление' : 'Расход'}</span><span className="text-sm font-semibold tabular-nums">{money(payment.amount)}</span></div>
          </button>)}</div>
        </> : <div className="p-4"><EmptyState title="Платежей по выбранным условиям нет">Измените период или снимите часть фильтров. Пустой список не означает отсутствие операций в реальной CRM.</EmptyState></div>}
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader><DialogTitle>Плановый платёж</DialogTitle><DialogDescription>Запись будет добавлена только в этот демонстрационный экран и исчезнет после перезагрузки.</DialogDescription></DialogHeader>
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
            <DialogFooter><Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Отмена</Button><Button type="submit">Добавить демо-запись</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Sheet open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <SheetContent className="w-[min(460px,92vw)] overflow-y-auto">
          {selected && <>
            <SheetHeader className="pr-8 text-left"><SheetTitle>Платёж {selected.id}</SheetTitle><SheetDescription>Детали демонстрационной записи · не данные 1С</SheetDescription></SheetHeader>
            <div className="mt-6 space-y-5 text-sm">
              <div className="rounded-lg border bg-muted/30 p-3"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{selected.counterparty}</p><p className="mt-1 text-xs text-muted-foreground">{selected.purpose}</p></div><StatusPill tone={pillTone(selected.status)}>{paymentStatusLabels[selected.status]}</StatusPill></div><p className="mt-4 text-xl font-semibold tabular-nums">{money(selected.amount)}</p></div>
              <DetailGroup title="Основная информация" rows={[["Тип", selected.type === 'income' ? 'Поступление' : 'Расход'], ["Плановая дата", shortDate(selected.date)], ["Фактическая дата", selected.actualDate ? shortDate(selected.actualDate) : 'Не указана'], ["Источник", 'Демо']]} />
              <DetailGroup title="Связи" rows={[["Проект", selected.projectName], ["Договор", selected.contractNo], ["Документы", selected.documents.length ? selected.documents.join(', ') : 'Нет демо-вложений']]} />
              <div><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">История статусов</h3><ol className="space-y-3 border-l pl-4">{selected.history.map((item) => <li key={`${item.date}-${item.text}`} className="relative text-xs"><span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full bg-primary" /><span className="font-medium">{shortDate(item.date)}</span><p className="mt-0.5 text-muted-foreground">{item.text}</p></li>)}</ol></div>
            </div>
          </>}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function DetailGroup({ title, rows }: { title: string; rows: [string, string][] }) {
  return <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3><dl className="space-y-2">{rows.map(([key, value]) => <div key={key} className="flex justify-between gap-4 text-xs"><dt className="text-muted-foreground">{key}</dt><dd className="text-right font-medium">{value}</dd></div>)}</dl></section>;
}
