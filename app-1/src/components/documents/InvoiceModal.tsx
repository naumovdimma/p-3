import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Receipt, Plus, Trash2, FileDown, Landmark, User, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { filesApi } from '@/services/api';
import {
  generateInvoicePdf,
  invoiceTotals,
  makeInvoiceFileName,
  R3_BANK_DEFAULTS,
  type BankDetails,
  type InvoiceData,
  type InvoiceLine,
} from '@/services/invoice-pdf-generator';
import { rubInWords } from '@/services/rub-in-words';

const BANK_STORAGE_KEY = 'r3-invoice-bank-details';

function loadBank(): BankDetails {
  try {
    const raw = localStorage.getItem(BANK_STORAGE_KEY);
    if (raw) return { ...R3_BANK_DEFAULTS, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return R3_BANK_DEFAULTS;
}

function emptyLine(): InvoiceLine {
  return { id: `l-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: '', unit: 'шт.', qty: 1, price: 0 };
}

export interface InvoicePrefill {
  number?: string;
  contract_number?: string;
  contract_date?: string;
  buyer_name?: string;
  buyer_inn?: string;
  buyer_kpp?: string;
  buyer_ogrn?: string;
  buyer_address?: string;
  buyer_phone?: string;
  buyer_email?: string;
  buyer_account?: string;
  buyer_bank_name?: string;
  buyer_corr_account?: string;
  buyer_bik?: string;
  lines?: InvoiceLine[];
}


interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prefill?: InvoicePrefill;
  /** Если указан — PDF дополнительно сохраняется в документы проекта */
  projectId?: string | number;
}

interface BuyerForm {
  name: string;
  inn: string;
  kpp: string;
  ogrn: string;
  address: string;
  phone: string;
  email: string;
  account: string;
  bank_name: string;
  corr_account: string;
  bik: string;
}

const EMPTY_BUYER: BuyerForm = {
  name: '', inn: '', kpp: '', ogrn: '', address: '', phone: '', email: '',
  account: '', bank_name: '', corr_account: '', bik: '',
};

export function InvoiceModal({ open, onOpenChange, prefill, projectId }: Props) {
  const [number, setNumber] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [contractNumber, setContractNumber] = useState('');
  const [contractDate, setContractDate] = useState('');
  const [buyer, setBuyer] = useState<BuyerForm>(EMPTY_BUYER);
  const [bank, setBank] = useState<BankDetails>(loadBank);
  const [showBank, setShowBank] = useState(false);
  const [vatPercent, setVatPercent] = useState(5);
  const [paymentDays, setPaymentDays] = useState(3);
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<InvoiceLine[]>([emptyLine()]);
  const [busy, setBusy] = useState(false);

  const patchBuyer = (patch: Partial<BuyerForm>) => setBuyer((prev) => ({ ...prev, ...patch }));

  // Подставляем данные проекта/КП при каждом открытии
  useEffect(() => {
    if (!open) return;
    setNumber(prefill?.number ?? '');
    setDate(new Date().toISOString().slice(0, 10));
    setContractNumber(prefill?.contract_number ?? '');
    setContractDate(prefill?.contract_date ?? '');
    setBuyer({
      ...EMPTY_BUYER,
      name: prefill?.buyer_name ?? '',
      inn: prefill?.buyer_inn ?? '',
      kpp: prefill?.buyer_kpp ?? '',
      ogrn: prefill?.buyer_ogrn ?? '',
      address: prefill?.buyer_address ?? '',
      phone: prefill?.buyer_phone ?? '',
      email: prefill?.buyer_email ?? '',
      account: prefill?.buyer_account ?? '',
      bank_name: prefill?.buyer_bank_name ?? '',
      corr_account: prefill?.buyer_corr_account ?? '',
      bik: prefill?.buyer_bik ?? '',
    });
    setLines(prefill?.lines && prefill.lines.length > 0 ? prefill.lines.map((l) => ({ ...l })) : [emptyLine()]);
    const saved = loadBank();
    setBank(saved);
    setShowBank(!saved.account && !saved.bik);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const data: InvoiceData = useMemo(
    () => ({
      number,
      date,
      contract_number: contractNumber || undefined,
      contract_date: contractDate || undefined,
      buyer_name: buyer.name,
      buyer_inn: buyer.inn || undefined,
      buyer_kpp: buyer.kpp || undefined,
      buyer_ogrn: buyer.ogrn || undefined,
      buyer_address: buyer.address || undefined,
      buyer_phone: buyer.phone || undefined,
      buyer_email: buyer.email || undefined,
      buyer_account: buyer.account || undefined,
      buyer_bank_name: buyer.bank_name || undefined,
      buyer_corr_account: buyer.corr_account || undefined,
      buyer_bik: buyer.bik || undefined,
      bank,
      vat_percent: vatPercent,
      payment_days: paymentDays,
      note: note || undefined,
      lines: lines.filter((l) => l.name.trim().length > 0),
    }),
    [number, date, contractNumber, contractDate, buyer, bank, vatPercent, paymentDays, note, lines],
  );


  const { total, vat } = invoiceTotals(data);

  const patchLine = (id: string, patch: Partial<InvoiceLine>) => {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const generate = async () => {
    if (!buyer.name.trim()) {
      toast.error('Укажите плательщика');
      return;
    }
    if (data.lines.length === 0) {
      toast.error('Добавьте хотя бы одну позицию');
      return;
    }
    setBusy(true);
    try {
      localStorage.setItem(BANK_STORAGE_KEY, JSON.stringify(bank));
      const blob = generateInvoicePdf(data);
      const fileName = makeInvoiceFileName(data);

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);

      if (projectId) {
        try {
          await filesApi.upload(String(projectId), new File([blob], fileName, { type: 'application/pdf' }), 'invoice');
        } catch (e) {
          console.warn('[InvoiceModal] upload failed', e);
        }
      }
      toast.success('Счёт сформирован');
      onOpenChange(false);
    } catch (e) {
      console.error('[InvoiceModal] generate failed', e);
      toast.error('Не удалось сформировать счёт');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt size={16} className="text-primary" /> Счёт на оплату
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Реквизиты счёта */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <Label className="typo-descriptor">Номер счёта</Label>
              <Input className="h-9" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="ЛП60406" />
            </div>
            <div>
              <Label className="typo-descriptor">Дата счёта</Label>
              <Input className="h-9" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <Label className="typo-descriptor">Договор №</Label>
              <Input className="h-9" value={contractNumber} onChange={(e) => setContractNumber(e.target.value)} placeholder="необязательно" />
            </div>
            <div>
              <Label className="typo-descriptor">Дата договора</Label>
              <Input className="h-9" type="date" value={contractDate} onChange={(e) => setContractDate(e.target.value)} />
            </div>
          </div>

          {/* Плательщик — набор полей как у Р-3 */}
          <div className="rounded-xl border border-border bg-card p-3 space-y-3">
            <div className="flex items-center gap-2">
              <User size={14} className="text-muted-foreground" />
              <h4 className="typo-section-label">Плательщик</h4>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-3">
                <Label className="typo-descriptor">Наименование</Label>
                <Input className="h-9" value={buyer.name} onChange={(e) => patchBuyer({ name: e.target.value })} placeholder="ООО «Ромашка»" />
              </div>
              <div>
                <Label className="typo-descriptor">ИНН</Label>
                <Input className="h-9" value={buyer.inn} onChange={(e) => patchBuyer({ inn: e.target.value })} />
              </div>
              <div>
                <Label className="typo-descriptor">КПП</Label>
                <Input className="h-9" value={buyer.kpp} onChange={(e) => patchBuyer({ kpp: e.target.value })} />
              </div>
              <div>
                <Label className="typo-descriptor">ОГРН</Label>
                <Input className="h-9" value={buyer.ogrn} onChange={(e) => patchBuyer({ ogrn: e.target.value })} />
              </div>
              <div className="sm:col-span-3">
                <Label className="typo-descriptor">Адрес</Label>
                <Input className="h-9" value={buyer.address} onChange={(e) => patchBuyer({ address: e.target.value })} />
              </div>
              <div>
                <Label className="typo-descriptor">Телефон</Label>
                <Input className="h-9" value={buyer.phone} onChange={(e) => patchBuyer({ phone: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <Label className="typo-descriptor">E-mail</Label>
                <Input className="h-9" value={buyer.email} onChange={(e) => patchBuyer({ email: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <Label className="typo-descriptor">Расчётный счёт</Label>
                <Input className="h-9" value={buyer.account} onChange={(e) => patchBuyer({ account: e.target.value })} />
              </div>
              <div>
                <Label className="typo-descriptor">Банк</Label>
                <Input className="h-9" value={buyer.bank_name} onChange={(e) => patchBuyer({ bank_name: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <Label className="typo-descriptor">Корр. счёт</Label>
                <Input className="h-9" value={buyer.corr_account} onChange={(e) => patchBuyer({ corr_account: e.target.value })} />
              </div>
              <div>
                <Label className="typo-descriptor">БИК</Label>
                <Input className="h-9" value={buyer.bik} onChange={(e) => patchBuyer({ bik: e.target.value })} />
              </div>
            </div>
          </div>

          {/* Реквизиты продавца — сохранены, вводить каждый раз не нужно */}
          <div className="rounded-xl border border-border bg-card p-3 space-y-3">
            <div className="flex items-center gap-2">
              <Landmark size={14} className="text-muted-foreground" />
              <h4 className="typo-section-label">Реквизиты Р-3 ГРУП</h4>
              <Badge variant="outline" className="ml-auto typo-descriptor">Сохранены</Badge>
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setShowBank((v) => !v)}>
                {showBank ? 'Скрыть' : 'Изменить'}
              </Button>
            </div>
            {!showBank ? (
              <p className="typo-descriptor text-muted-foreground">
                {[bank.bank_name, bank.account ? `р/с ${bank.account}` : '', bank.bik ? `БИК ${bank.bik}` : '']
                  .filter(Boolean)
                  .join(' · ') || 'Банковские реквизиты не заполнены'}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="typo-descriptor">Расчётный счёт</Label>
                  <Input className="h-9" value={bank.account} onChange={(e) => setBank({ ...bank, account: e.target.value })} />
                </div>
                <div>
                  <Label className="typo-descriptor">Банк</Label>
                  <Input className="h-9" value={bank.bank_name} onChange={(e) => setBank({ ...bank, bank_name: e.target.value })} placeholder="АО «АЛЬФА-БАНК» г. Москва" />
                </div>
                <div>
                  <Label className="typo-descriptor">Корр. счёт</Label>
                  <Input className="h-9" value={bank.corr_account} onChange={(e) => setBank({ ...bank, corr_account: e.target.value })} />
                </div>
                <div>
                  <Label className="typo-descriptor">БИК</Label>
                  <Input className="h-9" value={bank.bik} onChange={(e) => setBank({ ...bank, bik: e.target.value })} />
                </div>
              </div>
            )}
          </div>


          {/* Позиции */}
          <div className="rounded-xl border border-border bg-card p-3 space-y-2">
            <div className="flex items-center gap-2">
              <h4 className="typo-section-label">Позиции</h4>
              <Button variant="outline" size="sm" className="h-7 ml-auto gap-1.5 text-xs" onClick={() => setLines((p) => [...p, emptyLine()])}>
                <Plus size={12} /> Добавить строку
              </Button>
            </div>
            <div className="space-y-2">
              {lines.map((l) => (
                <div key={l.id} className="grid grid-cols-12 gap-2 items-center">
                  <Input
                    className="h-8 col-span-5 text-sm"
                    value={l.name}
                    onChange={(e) => patchLine(l.id, { name: e.target.value })}
                    placeholder="Наименование"
                  />
                  <Input
                    className="h-8 col-span-2 text-sm"
                    value={l.unit}
                    onChange={(e) => patchLine(l.id, { unit: e.target.value })}
                    placeholder="Ед."
                  />
                  <Input
                    className="h-8 col-span-1 text-sm"
                    type="number"
                    min={1}
                    value={l.qty}
                    onChange={(e) => patchLine(l.id, { qty: Math.max(1, Number(e.target.value) || 1) })}
                  />
                  <Input
                    className="h-8 col-span-3 text-sm"
                    type="number"
                    min={0}
                    value={l.price}
                    onChange={(e) => patchLine(l.id, { price: Math.max(0, Number(e.target.value) || 0) })}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 col-span-1"
                    onClick={() => setLines((p) => (p.length > 1 ? p.filter((x) => x.id !== l.id) : p))}
                  >
                    <Trash2 size={14} className="text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          {/* Условия и итог */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label className="typo-descriptor">НДС, %</Label>
              <Input className="h-9" type="number" min={0} value={vatPercent} onChange={(e) => setVatPercent(Math.max(0, Number(e.target.value) || 0))} />
            </div>
            <div>
              <Label className="typo-descriptor">Срок оплаты, дней</Label>
              <Input className="h-9" type="number" min={1} value={paymentDays} onChange={(e) => setPaymentDays(Math.max(1, Number(e.target.value) || 1))} />
            </div>
            <div className="sm:col-span-3">
              <Label className="typo-descriptor">Дополнительное условие</Label>
              <Textarea className="min-h-[56px] resize-none text-sm" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Например: доставка оплачивается отдельно" />
            </div>
          </div>

          <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 space-y-1">
            <div className="flex items-center justify-between">
              <span className="typo-descriptor">Итого</span>
              <span className="typo-text font-medium">{total.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="typo-descriptor">{vatPercent > 0 ? `в т.ч. НДС ${vatPercent}%` : 'НДС не облагается'}</span>
              <span className="typo-descriptor">{vat.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽</span>
            </div>
            <p className="typo-descriptor pt-1">{rubInWords(total)}</p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Отмена</Button>
          <Button className="gap-1.5" disabled={busy} onClick={generate}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />}
            Сформировать PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
