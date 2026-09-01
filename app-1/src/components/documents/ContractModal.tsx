import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { FileText, Plus, Trash2, FileDown, Landmark, User, Loader2, ListChecks, Pencil, RotateCcw, Database } from 'lucide-react';
import { toast } from 'sonner';
import { filesApi } from '@/services/api';
import { R3_BANK_DEFAULTS, type BankDetails } from '@/services/invoice-pdf-generator';
import {
  buildContractSections,
  contractTotals,
  generateContractPdf,
  makeContractFileName,
  EMPTY_CONTRACT_PARTY,
  type ContractData,
  type ContractEstimateLine,
  type ContractParty,
  type ContractSection,
} from '@/services/contract-pdf-generator';
import { rubInWords } from '@/services/rub-in-words';
import { ContractEditor } from './ContractEditor';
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
function emptyLine(): ContractEstimateLine {
  return { id: `e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: '', unit: 'шт.', qty: 1, price: 0 };
}
const dynamicValueLabels = (data: ContractData) => [
  ['Номер договора', data.number], ['Город', data.city], ['Заказчик', data.customer.name],
  ['Юридический адрес', data.customer.address], ['Адрес объекта', data.object_address],
  ['Наименование объекта', data.object_name], ['Ответственный подрядчика', data.responsible_contractor],
  ['Ответственный заказчика', data.responsible_customer],
].filter(([, value]) => value.trim().length > 0) as [string, string][];

function editorTextFor(sections: ContractSection[], data: ContractData): string {
  const heading = [`ДОГОВОР № ${data.number || '—'}`, `г. ${data.city || '—'}`, `Заказчик: ${data.customer.name || '—'}`,
    `Юридический адрес: ${data.customer.address || '—'}`, '', ''].join('\n');
  return `${heading}${sections.map((section) => `${section.title}\n${section.body}`).join('\n\n')}`;
}
function escapeHtml(value: string): string {
  return value.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] ?? char));
}
function highlightedEditorHtml(text: string, data: ContractData): string {
  let html = escapeHtml(text);
  dynamicValueLabels(data).sort((a, b) => b[1].length - a[1].length).forEach(([label, value]) => {
    const escaped = escapeHtml(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    html = html.replace(new RegExp(escaped, 'g'), `<mark class="contract-variable" title="${escapeHtml(label)} · значение из CRM">${escapeHtml(value)}</mark>`);
  });
  return html.replace(/\n/g, '<br />');
}
function dynamicValues(data: ContractData): string[] {
  return [
    data.number, data.city, data.customer.name, data.customer.address,
    data.object_address, data.object_name, data.responsible_contractor, data.responsible_customer,
  ];
}
function updateDynamicValues(text: string, previous: ContractData, current: ContractData): string {
  const oldValues = dynamicValues(previous);
  const newValues = dynamicValues(current);
  return oldValues.reduce((result, oldValue, index) => {
    const nextValue = newValues[index];
    return oldValue && nextValue && oldValue !== nextValue ? result.split(oldValue).join(nextValue) : result;
  }, text);
}
function sectionsFromEditorText(text: string, original: ContractSection[]): ContractSection[] {
  return original.map((section, index) => {
    const start = text.indexOf(section.title);
    if (start < 0) return section;
    const bodyStart = start + section.title.length;
    const nextStarts = original.slice(index + 1).map((next) => text.indexOf(next.title, bodyStart)).filter((position) => position >= 0);
    const body = text.slice(bodyStart, nextStarts[0] ?? text.length).replace(/^\s+/, '').trim();
    return { ...section, body };
  });
}
export interface ContractPrefill {
  number?: string;
  city?: string;
  object_name?: string;
  object_address?: string;
  customer?: Partial<ContractParty>;
  estimate?: ContractEstimateLine[];
  tz_text?: string;
  advance_percent?: number;
  responsible_contractor?: string;
  responsible_customer?: string;
}
interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prefill?: ContractPrefill;
  /** Если указан — PDF дополнительно сохраняется в документы проекта */
  projectId?: string | number;
  /** Кастомное сохранение PDF (например, в документы ежемесячного проекта) */
  onGenerated?: (blob: Blob, fileName: string) => Promise<void> | void;
  /** Заголовок модалки */
  titleText?: string;
}
export function ContractModal({ open, onOpenChange, prefill, projectId, onGenerated, titleText }: Props) {
  const [number, setNumber] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [city, setCity] = useState('Москва');
  const [customer, setCustomer] = useState<ContractParty>(EMPTY_CONTRACT_PARTY);
  const [bank, setBank] = useState<BankDetails>(loadBank);
  const [showBank, setShowBank] = useState(false);
  const [objectName, setObjectName] = useState('');
  const [objectAddress, setObjectAddress] = useState('');
  const [vatPercent, setVatPercent] = useState(5);
  const [advancePercent, setAdvancePercent] = useState(100);
  const [advanceDays, setAdvanceDays] = useState(3);
  const [workDays, setWorkDays] = useState(20);
  const [warrantyMonths, setWarrantyMonths] = useState(12);
  const [penaltyPercent, setPenaltyPercent] = useState(0.1);
  const [copies, setCopies] = useState(2);
  const [respContractor, setRespContractor] = useState('');
  const [respCustomer, setRespCustomer] = useState('');
  const [estimate, setEstimate] = useState<ContractEstimateLine[]>([emptyLine()]);
  const [tzText, setTzText] = useState('');
  const [sections, setSections] = useState<ContractSection[]>([]);
  const [editorText, setEditorText] = useState('');
  const [editing, setEditing] = useState(true);
  const [busy, setBusy] = useState(false);
  const dynamicDataRef = useRef<ContractData | null>(null);
  const patchCustomer = (patch: Partial<ContractParty>) => setCustomer((prev) => ({ ...prev, ...patch }));
  const data: ContractData = useMemo(
    () => ({
      number,
      date,
      city,
      customer,
      bank,
      object_name: objectName,
      object_address: objectAddress,
      vat_percent: vatPercent,
      advance_percent: advancePercent,
      advance_days: advanceDays,
      work_days: workDays,
      warranty_months: warrantyMonths,
      penalty_percent: penaltyPercent,
      responsible_contractor: respContractor,
      responsible_customer: respCustomer,
      sections,
      estimate: estimate.filter((l) => l.name.trim().length > 0),
      tz_text: tzText,
      copies,
    }),
    [number, date, city, customer, bank, objectName, objectAddress, vatPercent, advancePercent, advanceDays,
      workDays, warrantyMonths, penaltyPercent, respContractor, respCustomer, sections, estimate, tzText, copies],
  );
  // Подставляем данные проекта/КП при каждом открытии
  useEffect(() => {
    if (!open) return;
    const lines = prefill?.estimate && prefill.estimate.length > 0 ? prefill.estimate.map((l) => ({ ...l })) : [emptyLine()];
    const party: ContractParty = { ...EMPTY_CONTRACT_PARTY, ...(prefill?.customer ?? {}) };
    const saved = loadBank();
    setNumber(prefill?.number ?? '');
    setDate(new Date().toISOString().slice(0, 10));
    setCity(prefill?.city ?? 'Москва');
    setCustomer(party);
    setBank(saved);
    setShowBank(!saved.account && !saved.bik);
    setObjectName(prefill?.object_name ?? '');
    setObjectAddress(prefill?.object_address ?? '');
    setAdvancePercent(prefill?.advance_percent ?? 100);
    setRespContractor(prefill?.responsible_contractor ?? '');
    setRespCustomer(prefill?.responsible_customer ?? '');
    setEstimate(lines);
    setTzText(prefill?.tz_text ?? '');
    setSections([]);
      setEditorText('');
      setEditing(true);
      dynamicDataRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  // Текст пунктов пересобираем только по кнопке (чтобы не терять правки), но первый раз — автоматически
  useEffect(() => {
    if (open && sections.length === 0) {
      const nextSections = buildContractSections({ ...data, sections: [] });
      setSections(nextSections);
      const initialText = editorTextFor(nextSections, data);
      setEditorText(initialText);
      dynamicDataRef.current = { ...data, sections: nextSections };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sections.length]);
  const { total, vat, advance } = contractTotals(data);
  const patchLine = (id: string, patch: Partial<ContractEstimateLine>) => {
    setEstimate((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };
  const rollback = () => {
    if (!window.confirm('Вы уверены? Все ручные изменения в тексте договора будут потеряны.')) return;
    const nextSections = buildContractSections({ ...data, sections: [] });
    setSections(nextSections);
    setEditorText(editorTextFor(nextSections, data));
    setEditing(false);
    dynamicDataRef.current = { ...data, sections: nextSections };
    toast.success('Договор возвращён к исходному тексту');
  };

  const refill = () => {
    const previousData = dynamicDataRef.current;
    const nextText = previousData ? updateDynamicValues(editorText, previousData, data) : editorText;
    setEditorText(nextText);
    dynamicDataRef.current = { ...data, sections };
    toast.success('Данные CRM подставлены в договор');
  };

  const generate = async () => {
    if (!customer.name.trim()) {
      toast.error('Укажите заказчика');
      return;
    }
    if (data.estimate.length === 0) {
      toast.error('Добавьте хотя бы одну позицию сметы');
      return;
    }
    setBusy(true);
    try {
      localStorage.setItem(BANK_STORAGE_KEY, JSON.stringify(bank));
      const pdfData = { ...data, sections: sectionsFromEditorText(editorText, sections) };
      const blob = generateContractPdf(pdfData);
      const fileName = makeContractFileName(pdfData);

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);

      if (onGenerated) {
        try {
          await onGenerated(blob, fileName);
        } catch (e) {
          console.warn('[ContractModal] onGenerated failed', e);
        }
      } else if (projectId) {
        try {
          await filesApi.upload(String(projectId), new File([blob], fileName, { type: 'application/pdf' }), 'contract_draft');
        } catch (e) {
          console.warn('[ContractModal] upload failed', e);
        }
      }
      toast.success('Договор сформирован');
      onOpenChange(false);
    } catch (e) {
      console.error('[ContractModal] generate failed', e);
      toast.error('Не удалось сформировать договор');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText size={18} className="text-primary" />
            {titleText ?? 'Договор подряда — ООО «Р-3 ГРУП»'}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5">
          {/* Общие данные */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <Label className="typo-descriptor">Номер договора</Label>
              <Input className="h-9 text-sm" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="12/2026" />
            </div>
            <div className="space-y-1">
              <Label className="typo-descriptor">Дата</Label>
              <Input type="date" className="h-9 text-sm" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="typo-descriptor">Город</Label>
              <Input className="h-9 text-sm" value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="typo-descriptor">Экземпляров</Label>
              <Input type="number" min={1} className="h-9 text-sm" value={copies} onChange={(e) => setCopies(Math.max(1, parseInt(e.target.value) || 2))} />
            </div>
          </div>

          {/* Объект */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="typo-descriptor">Наименование объекта</Label>
              <Input className="h-9 text-sm" value={objectName} onChange={(e) => setObjectName(e.target.value)} placeholder="Сопряжение систем БЦ «Северный»" />
            </div>
            <div className="space-y-1">
              <Label className="typo-descriptor">Адрес объекта</Label>
              <Input className="h-9 text-sm" value={objectAddress} onChange={(e) => setObjectAddress(e.target.value)} placeholder="г. Москва, ул. ..." />
            </div>
          </div>

          {/* Заказчик */}
          <div className="rounded-xl border border-border p-3 space-y-3">
            <div className="flex items-center gap-2">
              <User size={14} className="text-muted-foreground" />
              <span className="typo-section-label">Заказчик</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <Label className="typo-descriptor">Наименование</Label>
                <Input className="h-9 text-sm" value={customer.name} onChange={(e) => patchCustomer({ name: e.target.value })} placeholder="ООО «Ромашка»" />
              </div>
              {([
                ['inn', 'ИНН'], ['kpp', 'КПП'], ['ogrn', 'ОГРН'], ['phone', 'Телефон'], ['email', 'E-mail'],
              ] as const).map(([key, label]) => (
                <div key={key} className="space-y-1">
                  <Label className="typo-descriptor">{label}</Label>
                  <Input className="h-9 text-sm" value={customer[key]} onChange={(e) => patchCustomer({ [key]: e.target.value })} />
                </div>
              ))}
              <div className="space-y-1 sm:col-span-2">
                <Label className="typo-descriptor">Адрес</Label>
                <Input className="h-9 text-sm" value={customer.address} onChange={(e) => patchCustomer({ address: e.target.value })} />
              </div>
              {([
                ['account', 'Расчётный счёт'], ['bank_name', 'Банк'], ['corr_account', 'Корр. счёт'], ['bik', 'БИК'],
              ] as const).map(([key, label]) => (
                <div key={key} className="space-y-1">
                  <Label className="typo-descriptor">{label}</Label>
                  <Input className="h-9 text-sm" value={customer[key]} onChange={(e) => patchCustomer({ [key]: e.target.value })} />
                </div>
              ))}
              <div className="space-y-1">
                <Label className="typo-descriptor">Должность подписанта (в лице кого)</Label>
                <Input className="h-9 text-sm" value={customer.signer_title_genitive} onChange={(e) => patchCustomer({ signer_title_genitive: e.target.value })} placeholder="Генерального директора" />
              </div>
              <div className="space-y-1">
                <Label className="typo-descriptor">ФИО подписанта (род. падеж)</Label>
                <Input className="h-9 text-sm" value={customer.signer_name_genitive} onChange={(e) => patchCustomer({ signer_name_genitive: e.target.value })} placeholder="Иванова Ивана Ивановича" />
              </div>
              <div className="space-y-1">
                <Label className="typo-descriptor">Должность в блоке подписи</Label>
                <Input className="h-9 text-sm" value={customer.signer_title} onChange={(e) => patchCustomer({ signer_title: e.target.value })} placeholder="Генеральный директор" />
              </div>
              <div className="space-y-1">
                <Label className="typo-descriptor">Подпись (Иванов И.И.)</Label>
                <Input className="h-9 text-sm" value={customer.signer_short} onChange={(e) => patchCustomer({ signer_short: e.target.value })} />
              </div>
            </div>
          </div>

          {/* Реквизиты Р-3 */}
          <div className="rounded-xl border border-border p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Landmark size={14} className="text-muted-foreground" />
                <span className="typo-section-label shrink-0">Реквизиты Р-3 ГРУП</span>
                {!showBank && (
                  <span className="typo-descriptor truncate">
                    р/с {bank.account || '—'} · {bank.bank_name || '—'} · БИК {bank.bik || '—'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge variant="secondary" className="font-normal text-xs">Запоминаются</Badge>
                <Button variant="ghost" size="sm" onClick={() => setShowBank((v) => !v)}>{showBank ? 'Свернуть' : 'Изменить'}</Button>
              </div>
            </div>
            {showBank && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {([
                  ['account', 'Расчётный счёт'], ['bank_name', 'Банк'], ['corr_account', 'Корр. счёт'], ['bik', 'БИК'],
                ] as const).map(([key, label]) => (
                  <div key={key} className="space-y-1">
                    <Label className="typo-descriptor">{label}</Label>
                    <Input className="h-9 text-sm" value={bank[key] ?? ''} onChange={(e) => setBank({ ...bank, [key]: e.target.value })} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Условия */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {([
              ['НДС, %', vatPercent, setVatPercent],
              ['Аванс, %', advancePercent, setAdvancePercent],
              ['Срок аванса, дн.', advanceDays, setAdvanceDays],
              ['Срок работ, раб. дн.', workDays, setWorkDays],
              ['Гарантия, мес.', warrantyMonths, setWarrantyMonths],
              ['Пеня, %/день', penaltyPercent, setPenaltyPercent],
            ] as const).map(([label, value, setter]) => (
              <div key={label} className="space-y-1">
                <Label className="typo-descriptor">{label}</Label>
                <Input
                  className="h-9 text-sm text-right"
                  value={value}
                  onChange={(e) => (setter as (v: number) => void)(parseFloat(e.target.value.replace(',', '.')) || 0)}
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="typo-descriptor">Ответственный от Подрядчика</Label>
              <Input className="h-9 text-sm" value={respContractor} onChange={(e) => setRespContractor(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="typo-descriptor">Ответственный от Заказчика</Label>
              <Input className="h-9 text-sm" value={respCustomer} onChange={(e) => setRespCustomer(e.target.value)} />
            </div>
          </div>

          {/* Приложение 1 — смета */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ListChecks size={14} className="text-muted-foreground" />
                <span className="typo-section-label">Приложение № 1 — Сметный расчёт</span>
              </div>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setEstimate((p) => [...p, emptyLine()])}>
                <Plus size={14} /> Позиция
              </Button>
            </div>
            <div className="space-y-2">
              {estimate.map((l) => (
                <div key={l.id} className="grid grid-cols-12 gap-2 items-center">
                  <Input className="col-span-5 h-9 text-sm" placeholder="Наименование работ" value={l.name} onChange={(e) => patchLine(l.id, { name: e.target.value })} />
                  <Input className="col-span-2 h-9 text-sm" placeholder="Ед." value={l.unit} onChange={(e) => patchLine(l.id, { unit: e.target.value })} />
                  <Input className="col-span-1 h-9 text-sm text-right" value={l.qty} onChange={(e) => patchLine(l.id, { qty: parseFloat(e.target.value.replace(',', '.')) || 0 })} />
                  <Input className="col-span-2 h-9 text-sm text-right" value={l.price} onChange={(e) => patchLine(l.id, { price: parseFloat(e.target.value.replace(',', '.')) || 0 })} />
                  <div className="col-span-1 typo-descriptor text-right">{(l.qty * l.price).toLocaleString('ru-RU')}</div>
                  <Button variant="ghost" size="icon" className="col-span-1 h-9 w-9" onClick={() => setEstimate((p) => p.filter((x) => x.id !== l.id))}>
                    <Trash2 size={14} className="text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </div>
            <div className="flex flex-col items-end gap-0.5 pt-1">
              <span className="typo-text">Итого: {total.toLocaleString('ru-RU')} ₽ (в т.ч. НДС {vatPercent}% — {vat.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽)</span>
              <span className="typo-descriptor">Аванс {advancePercent}%: {advance.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽</span>
              <span className="typo-descriptor">{rubInWords(total)}</span>
            </div>
          </div>

          {/* Приложение 2 — ТЗ */}
          <div className="space-y-1">
            <Label className="typo-descriptor">Приложение № 2 — Техническое задание (каждый абзац с новой строки)</Label>
            <Textarea className="text-sm min-h-[110px]" value={tzText} onChange={(e) => setTzText(e.target.value)} placeholder="1. Общие требования...&#10;2. Состав работ..." />
          </div>

          {/* Единый WYSIWYG-текст договора */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="typo-section-label">Текст договора</div>
                <div className="text-xs text-muted-foreground mt-1">Редактируйте обычный текст прямо в документе. Выделенные места подтягиваются из CRM.</div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant={editing ? 'default' : 'outline'} size="sm" className="gap-1.5" onClick={() => setEditing((value) => !value)}>
                  <Pencil size={14} /> {editing ? 'Завершить редактирование' : 'Редактировать'}
                </Button>
                <Button variant="outline" size="sm" className="gap-1.5" onClick={refill}>
                  <Database size={14} /> Дозаполнить
                </Button>
                <Button variant="outline" size="sm" className="gap-1.5" onClick={rollback}>
                  <RotateCcw size={14} /> Вернуть исходный текст
                </Button>
              </div>
            </div>
            <div className="contract-editor-paper rounded-xl border border-border bg-background p-6 shadow-sm">
              <ContractEditor
                text={editorText}
                editing={editing}
                html={highlightedEditorHtml(editorText, data)}
                onTextChange={setEditorText}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-6 rounded bg-primary/15 ring-1 ring-primary/30" /> Динамические данные CRM</span>
              <span>«Дозаполнить» обновляет только динамические данные CRM и сохраняет ручные правки.</span>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Отмена</Button>
          <Button className="gap-2" onClick={generate} disabled={busy}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />}
            Сформировать договор
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
