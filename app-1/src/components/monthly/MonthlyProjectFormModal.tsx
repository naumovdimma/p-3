import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Plus, Trash2 } from 'lucide-react';
import { monthlyApi } from '@/services/monthly-projects';
import type { MonthlyAddress, MonthlyProject } from '@/types/monthly-project';
import { toast } from 'sonner';
import { BillingDaySelect } from '@/components/monthly/BillingDaySelect';
import { ObjectSearchSelect } from '@/components/objects/ObjectSearchSelect';
import { objectsApi } from '@/services/object-passports';


interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated?: (project: MonthlyProject) => void;
  initial?: Partial<MonthlyProject>;
}


export function MonthlyProjectFormModal({ open, onOpenChange, onCreated, initial }: Props) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [clientName, setClientName] = useState(initial?.client_name ?? '');
  const [inn, setInn] = useState(initial?.client_inn ?? '');
  const [bik, setBik] = useState(initial?.client_bik ?? '');
  const [account, setAccount] = useState(initial?.client_account ?? '');
  const [email, setEmail] = useState(initial?.client_email ?? '');
  const [phone, setPhone] = useState(initial?.client_phone ?? '');
  const [addresses, setAddresses] = useState<MonthlyAddress[]>(initial?.addresses ?? []);
  const [services, setServices] = useState(
    initial?.services ?? { apu: false, rspi: false, fire: false, channels: true },
  );
  const [noChannels, setNoChannels] = useState(initial?.no_channels_provided ?? false);
  const [channelOnly, setChannelOnly] = useState(initial?.is_channel_only ?? false);
  const [start, setStart] = useState(initial?.contract_start_date ?? '');
  const [end, setEnd] = useState(initial?.contract_end_date ?? '');
  const [billingDay, setBillingDay] = useState<number>(initial?.billing_day ?? 30);
  const [amount, setAmount] = useState<number>(initial?.monthly_amount ?? 0);
  const [paymentDeadlineDays, setPaymentDeadlineDays] = useState<number>(initial?.payment_deadline_days ?? 10);
  const [notes, setNotes] = useState(initial?.notes ?? '');

  const validAddresses = addresses.filter((a) => !!a.object_id && a.address.trim().length > 0);

  const canSubmit =
    title.trim().length > 0 &&
    clientName.trim().length > 0 &&
    validAddresses.length > 0 &&
    !!start &&
    !!end;

  const submit = async () => {
    if (!canSubmit) {
      toast.error('Заполните заказчика, выберите объект обслуживания и обе даты');
      return;
    }
    try {
      const created = await monthlyApi.create({
        title: title.trim(),
        client_name: clientName.trim(),
        client_inn: inn || undefined,
        client_bik: bik || undefined,
        client_account: account || undefined,
        client_email: email || undefined,
        client_phone: phone || undefined,
        addresses: validAddresses,
        object_id: validAddresses[0]?.object_id,
        services,
        is_channel_only: channelOnly,
        no_channels_provided: noChannels,
        contract_start_date: start,
        contract_end_date: end,
        billing_day: billingDay,
        monthly_amount: Number(amount) || 0,
        payment_deadline_days: paymentDeadlineDays,
        notes: notes || undefined,
        parent_project_id: initial?.parent_project_id,
      });
      for (const a of validAddresses) {
        if (!a.object_id) continue;
        try { await objectsApi.update(a.object_id, { status: 'active_service' }); } catch { /* noop */ }
      }
      toast.success('Проект «Ежемесячные услуги» создан');
      onCreated?.(created);
      onOpenChange(false);
    } catch (e) {
      console.warn('create failed', e);
      toast.error('Не удалось создать проект');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle>Новый договор на ТО и каналы</DialogTitle>
        </DialogHeader>

        <div className="space-y-5 text-[14px]">
          <section className="space-y-3">
            <h3 className="text-[16px] font-semibold">Объект и заказчик</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <Label>Название</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="ТО и каналы: ООО Ромашка" />
              </div>
              <div>
                <Label>Заказчик</Label>
                <Input value={clientName} onChange={(e) => setClientName(e.target.value)} />
              </div>
              <div>
                <Label>ИНН</Label>
                <Input value={inn} onChange={(e) => setInn(e.target.value)} />
              </div>
              <div>
                <Label>Email</Label>
                <Input value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div>
                <Label>Телефон</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div>
                <Label>БИК</Label>
                <Input value={bik} onChange={(e) => setBik(e.target.value)} />
              </div>
              <div>
                <Label>Расчётный счёт</Label>
                <Input value={account} onChange={(e) => setAccount(e.target.value)} />
              </div>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-[16px] font-semibold">Объект обслуживания *</h3>
            <p className="text-xs text-muted-foreground">
              Только объекты из реестра «Объекты». Можно выбрать несколько объектов договора.
            </p>
            <ObjectSearchSelect
              value={addresses.map((a) => a.object_id!).filter(Boolean)}
              onChange={(ids) =>
                setAddresses(
                  ids.map((id) => {
                    const existing = addresses.find((a) => a.object_id === id);
                    const obj = objectsApi.get(id);
                    return existing
                      ? { ...existing, address: obj?.address ?? existing.address }
                      : { id: `addr_${id}`, object_id: id, address: obj?.address ?? '' };
                  }),
                )
              }
            />
          </section>

          <section className="space-y-2">
            <h3 className="text-[16px] font-semibold">Услуги</h3>
            <div className="grid grid-cols-2 gap-2">
              {([
                ['apu', 'АПУ'],
                ['rspi', 'РСПИ'],
                ['fire', 'Пожарка'],
                ['channels', 'Каналы связи'],
              ] as const).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <Checkbox
                    checked={services[key]}
                    onCheckedChange={(v) => setServices({ ...services, [key]: !!v })}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            <label className="flex items-center gap-2 pt-1 cursor-pointer">
              <Checkbox checked={noChannels} onCheckedChange={(v) => setNoChannels(!!v)} />
              <span>Каналы не предоставляем</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <Checkbox checked={channelOnly} onCheckedChange={(v) => setChannelOnly(!!v)} />
              <span>Только каналы (без выезда инженера)</span>
            </label>
          </section>

          <section className="space-y-2">
            <h3 className="text-[16px] font-semibold">Сроки и оплата</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Дата начала</Label>
                <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
              </div>
              <div>
                <Label>Дата окончания</Label>
                <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
              </div>
              <div>
                <Label>Число закрытия (день месяца)</Label>
                <BillingDaySelect value={billingDay} onChange={setBillingDay} className="w-full" />

              </div>
              <div>
                <Label>Сумма за месяц, ₽</Label>
                <Input
                  type="number"
                  min={0}
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value) || 0)}
                />
              </div>
              <div>
                <Label>Дедлайн оплаты, дней</Label>
                <Input
                  type="number"
                  min={1}
                  value={paymentDeadlineDays}
                  onChange={(e) => setPaymentDeadlineDays(Number(e.target.value) || 10)}
                />
              </div>
            </div>
          </section>

          <section>
            <Label>Заметки</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </section>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Отмена</Button>
          <Button onClick={submit} disabled={!canSubmit}>Создать</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
