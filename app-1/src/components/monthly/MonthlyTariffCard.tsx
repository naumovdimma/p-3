import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChevronDown, ChevronRight, History, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { monthlyApi, getCurrentTariff, getPeriodMonths } from '@/services/monthly-projects';
import {
  MONTHLY_BILLING_PERIOD_LABELS,
  MONTHLY_TARIFF_REASON_LABELS,
} from '@/types/monthly-project';
import type {
  MonthlyProject,
  MonthlyBillingPeriod,
  MonthlyTariffReason,
} from '@/types/monthly-project';

const fmt = (n: number) => `${new Intl.NumberFormat('ru-RU').format(n)} ₽`;

interface Props {
  project: MonthlyProject;
  canManage: boolean;
  userName?: string;
}

/**
 * Тариф ТО: действующая ставка, смена тарифа с датой вступления в силу,
 * история ставок и периодичность выставления счетов.
 */
export function MonthlyTariffCard({ project, canManage, userName }: Props) {
  const [open, setOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [amount, setAmount] = useState<number>(project.monthly_amount || 0);
  const [from, setFrom] = useState<string>(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState<MonthlyTariffReason>('indexation');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const current = getCurrentTariff(project);
  const period: MonthlyBillingPeriod = project.billing_period ?? 'month';
  const months = getPeriodMonths(project);

  const history = useMemo(
    () => [...(project.tariff_history ?? [])].sort((a, b) => b.effective_from.localeCompare(a.effective_from)),
    [project.tariff_history],
  );

  const submit = async () => {
    if (!amount || amount <= 0) {
      toast.error('Укажите сумму тарифа');
      return;
    }
    setBusy(true);
    try {
      await monthlyApi.changeTariff(project.id, { amount, effective_from: from, reason, comment }, userName);
      toast.success('Тариф изменён');
      setOpen(false);
      setComment('');
    } catch {
      toast.error('Не удалось изменить тариф');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-md border border-border p-3 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="typo-descriptor text-muted-foreground">Текущий тариф</div>
          <div className="text-[16px] font-medium">
            {fmt(current.amount)}<span className="text-[14px] text-muted-foreground">/мес</span>
          </div>
          <div className="typo-descriptor text-muted-foreground">
            {current.since ? `действует с ${current.since}` : 'дата начала не задана'}
          </div>
        </div>
        {canManage && (
          <Button size="sm" variant="outline" onClick={() => { setAmount(current.amount); setOpen(true); }}>
            <Pencil size={13} className="mr-1.5" /> Изменить тариф
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-1 border-t border-border text-[14px]">
        <div>
          <div className="typo-descriptor text-muted-foreground">Периодичность</div>
          <div className="mt-1.5">Месяц</div>
        </div>
        <div>
          <div className="typo-descriptor text-muted-foreground">Сумма цикла</div>
          <div className="mt-1.5">{fmt(current.amount * months)}</div>
        </div>
      </div>

      {history.length > 0 && (
        <div className="pt-1 border-t border-border">
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className="flex items-center gap-1.5 typo-descriptor text-muted-foreground hover:text-foreground"
          >
            {historyOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <History size={13} /> История тарифа ({history.length})
          </button>
          {historyOpen && (
            <div className="mt-2 space-y-1.5">
              {history.map((t) => (
                <div key={t.id} className="flex items-start justify-between gap-2 rounded-md border border-border px-2 py-1.5 text-[14px]">
                  <div className="min-w-0">
                    <div>{t.effective_from} → {fmt(t.amount)}</div>
                    {t.comment && <div className="typo-descriptor text-muted-foreground truncate">{t.comment}</div>}
                  </div>
                  {t.reason && (
                    <Badge variant="outline" className="font-normal shrink-0">
                      {MONTHLY_TARIFF_REASON_LABELS[t.reason]}
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Изменение тарифа</DialogTitle>
            <DialogDescription>
              Прошлые циклы пересчитаны не будут — новая ставка применяется к циклам с даты вступления в силу.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="typo-descriptor">Новая сумма, ₽/мес</Label>
              <Input
                type="number"
                min={0}
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value) || 0)}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="typo-descriptor">Дата вступления в силу</Label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label className="typo-descriptor">Причина</Label>
              <Select value={reason} onValueChange={(v) => setReason(v as MonthlyTariffReason)}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(MONTHLY_TARIFF_REASON_LABELS) as MonthlyTariffReason[]).map((k) => (
                    <SelectItem key={k} value={k}>{MONTHLY_TARIFF_REASON_LABELS[k]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="typo-descriptor">Комментарий</Label>
              <Textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Например: индексация по п. 4.3 договора"
                className="mt-1"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Отмена</Button>
            <Button onClick={() => void submit()} disabled={busy}>Применить тариф</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
