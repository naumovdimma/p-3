import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Plus, Trash2, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { monthlyApi, getExtrasTotal } from '@/services/monthly-projects';
import type { MonthlyProject, MonthlyServiceCycle } from '@/types/monthly-project';

const fmtMoney = (n: number) => `${new Intl.NumberFormat('ru-RU').format(n)} ₽`;

interface Props {
  project: MonthlyProject;
  cycle: MonthlyServiceCycle;
  canManage: boolean;
  userName?: string;
}

/**
 * Дополнительные работы за период (АВР, разовые выезды, модернизация).
 * Суммы с флагом «в УПД» прибавляются к итогу цикла.
 */
export function MonthlyCycleExtras({ project, cycle, canManage, userName }: Props) {
  const [adding, setAdding] = useState(false);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState<number>(0);
  const [inUpd, setInUpd] = useState(true);

  const extras = cycle.extras ?? [];
  const total = getExtrasTotal(cycle, false);
  const updTotal = getExtrasTotal(cycle);

  const submit = async () => {
    if (!description.trim()) {
      toast.error('Опишите выполненные работы');
      return;
    }
    await monthlyApi.addCycleExtra(project.id, cycle.id, { description: description.trim(), amount, in_upd: inUpd }, userName);
    toast.success('Доп. работы добавлены');
    setDescription('');
    setAmount(0);
    setInUpd(true);
    setAdding(false);
  };

  return (
    <section className="rounded-md border border-border p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[14px] font-medium flex items-center gap-1.5">
          <Wrench size={14} /> Дополнительные работы
        </h3>
        {canManage && !adding && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Plus size={13} className="mr-1" /> Добавить
          </Button>
        )}
      </div>

      {extras.length === 0 && !adding && (
        <div className="text-[13px] text-muted-foreground">
          Платных работ сверх абонплаты за период нет.
        </div>
      )}

      {extras.length > 0 && (
        <div className="space-y-1.5">
          {extras.map((e) => (
            <div key={e.id} className="flex items-start justify-between gap-2 rounded-md border border-border px-2 py-1.5 text-[14px]">
              <div className="min-w-0">
                <div className="truncate">{e.description}</div>
                <div className="typo-descriptor text-muted-foreground">
                  {new Date(e.created_at).toLocaleDateString('ru-RU')}
                  {e.author ? ` · ${e.author}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {!e.in_upd && <Badge variant="outline" className="font-normal">не в УПД</Badge>}
                <span className="font-medium">{fmtMoney(e.amount)}</span>
                {canManage && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-status-error"
                    onClick={() => void monthlyApi.removeCycleExtra(project.id, cycle.id, e.id, userName)}
                  >
                    <Trash2 size={13} />
                  </Button>
                )}
              </div>
            </div>
          ))}
          <div className="flex items-center justify-between pt-1.5 border-t border-border text-[14px]">
            <span className="text-muted-foreground">Итого доп. работ</span>
            <span className="font-medium">
              {fmtMoney(total)}
              {updTotal !== total && (
                <span className="text-muted-foreground"> (в УПД {fmtMoney(updTotal)})</span>
              )}
            </span>
          </div>
        </div>
      )}

      {adding && (
        <div className="space-y-2 rounded-md border border-border bg-muted/30 p-2">
          <Input
            value={description}
            onChange={(ev) => setDescription(ev.target.value)}
            placeholder="Например: замена коммутатора, выезд по АВР"
          />
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={0}
              value={amount}
              onChange={(ev) => setAmount(Number(ev.target.value) || 0)}
              placeholder="Сумма, ₽"
              className="w-40"
            />
            <label className="flex items-center gap-1.5 text-[14px] cursor-pointer">
              <Checkbox checked={inUpd} onCheckedChange={(v) => setInUpd(v === true)} />
              Включить в УПД
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>Отмена</Button>
            <Button size="sm" onClick={() => void submit()}>Сохранить</Button>
          </div>
        </div>
      )}
    </section>
  );
}
