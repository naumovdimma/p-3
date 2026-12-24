import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { FileText, Plus, Trash2, User, Loader2, ListChecks, Pencil, RotateCcw, Database } from 'lucide-react';
import { toast } from 'sonner';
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
  type ContractObject,
} from '@/services/contract-pdf-generator';
import { rubInWords } from '@/services/rub-in-words';
import { legalEntitiesApi, subscribeLegalEntities, type LegalEntity } from '@/services/legal-entities';
import { ContractEditor } from './ContractEditor';
import { ContractRequisitesSection } from './ContractRequisitesSection';
import { ContractObjectsFields } from './ContractObjectsFields';
import { editorTextFor, highlightedEditorHtml, sectionsFromEditorText, updateDynamicValues } from './contract-editor-content';
import { generateContractDocx } from '@/services/docx-generators';
import { saveContractFilePair, type GeneratedContractFile } from '@/services/contract-file-persistence';
import { contractSaveErrorMessage } from '@/services/contract-save-error';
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
export interface ContractPrefill {
  number?: string;
  city?: string;
  object_name?: string;
  object_address?: string;
  objects?: ContractObject[];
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
  /** Если указан — обе версии договора сохраняются в документы проекта. */
  projectId?: string | number;
  /** Кастомное сохранение обеих версий договора (например, в ежемесячный проект). */
  onGenerated?: (files: GeneratedContractFile[], requestId: string, requestFingerprint: string) => Promise<void> | void;
  /** Отличает операции одного конструктора для разных карточек. */
  generationScope?: string;
  /** Заголовок модалки */
  titleText?: string;
}
export function ContractModal({ open, onOpenChange, prefill, projectId, onGenerated, generationScope, titleText }: Props) {
  const [number, setNumber] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [city, setCity] = useState('Москва');
  const [customer, setCustomer] = useState<ContractParty>(EMPTY_CONTRACT_PARTY);
  const [bank, setBank] = useState<BankDetails>(loadBank);
  const [legalEntities, setLegalEntities] = useState<LegalEntity[]>(() => legalEntitiesApi.list());
  const [selectedLegalEntityId, setSelectedLegalEntityId] = useState('');
  const [legalEntitiesState, setLegalEntitiesState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [showBank, setShowBank] = useState(false);
  const [objects, setObjects] = useState<ContractObject[]>([]);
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
  const pendingSaveRef = useRef<{ fingerprint: string; requestId: string } | null>(null);
  // Parents build the prefill object from live CRM/project state. Keep a
  // stable value-based key so an async questionnaire response is applied
  // while the modal is open, without resetting it on every parent render.
  const prefillKey = JSON.stringify(prefill ?? {});
  const patchCustomer = (patch: Partial<ContractParty>) => setCustomer((prev) => ({ ...prev, ...patch }));
  const data: ContractData = useMemo(
    () => ({
      number,
      date,
      city,
      customer,
      bank,
      object_name: objects[0]?.name ?? '',
      object_address: objects[0]?.address ?? '',
      objects,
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
    [number, date, city, customer, bank, objects, vatPercent, advancePercent, advanceDays,
      workDays, warrantyMonths, penaltyPercent, respContractor, respCustomer, sections, estimate, tzText, copies],
  );
  // Подставляем данные проекта/КП при каждом открытии
  useEffect(() => {
    const unsubscribe = subscribeLegalEntities(() => setLegalEntities(legalEntitiesApi.list()));
    void legalEntitiesApi.load()
      .then((rows) => {
        setLegalEntities(rows);
        setLegalEntitiesState('ready');
      })
      .catch(() => setLegalEntitiesState('error'));
    return unsubscribe;
  }, []);
  useEffect(() => {
    if (!open) return;
    const lines = prefill?.estimate && prefill.estimate.length > 0 ? prefill.estimate.map((l) => ({ ...l })) : [emptyLine()];
    const party: ContractParty = { ...EMPTY_CONTRACT_PARTY, ...(prefill?.customer ?? {}) };
    const selected = legalEntitiesApi.get(selectedLegalEntityId) ?? legalEntitiesApi.default();
    const saved = selected
      ? { account: selected.account || '', bank_name: selected.bank_name || '', corr_account: selected.corr_account || '', bik: selected.bik || '' }
      : loadBank();
    setNumber(prefill?.number ?? '');
    setDate(new Date().toISOString().slice(0, 10));
    setCity(prefill?.city ?? 'Москва');
    setCustomer(party);
    setBank(saved);
    setSelectedLegalEntityId(selected?.id ?? '');
    setShowBank(!saved.account && !saved.bik);
    setObjects(prefill?.objects?.length ? prefill.objects.map((object) => ({ ...object })) : [{
      number: '1', name: prefill?.object_name ?? '', address: prefill?.object_address ?? '',
    }]);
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
  }, [open, prefillKey]);

  // The directory is loaded independently of the modal. Apply its default
  // card once it arrives, without reinitialising the document editor.
  useEffect(() => {
    if (!open || legalEntitiesState !== 'ready' || selectedLegalEntityId) return;
    const entity = legalEntitiesApi.default();
    if (!entity) return;
    setSelectedLegalEntityId(entity.id);
    setBank({
      account: entity.account || '',
      bank_name: entity.bank_name || '',
      corr_account: entity.corr_account || '',
      bik: entity.bik || '',
    });
    setShowBank(!(entity.account && entity.bik));
  }, [open, legalEntitiesState, selectedLegalEntityId]);

  const selectLegalEntity = (id: string) => {
    setSelectedLegalEntityId(id);
    const entity = legalEntitiesApi.get(id);
    if (!entity) return;
    setBank({
      account: entity.account || '',
      bank_name: entity.bank_name || '',
      corr_account: entity.corr_account || '',
      bik: entity.bik || '',
    });
  };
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
  }, [open, sections.length, number, city, objects, customer.name]);
  const { total, vat, advance } = contractTotals(data);
  const patchObject = (number: string, patch: Partial<ContractObject>) => {
    setObjects((prev) => prev.map((object) => (object.number === number ? { ...object, ...patch } : object)));
  };
  const addObject = () => setObjects((prev) => [...prev, { number: String(prev.length + 1), name: '', address: '' }]);
  const removeObject = (number: string) => setObjects((prev) => {
    const next = prev.filter((object) => object.number !== number);
    return next.map((object, index) => ({ ...object, number: String(index + 1) }));
  });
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
    if (nextText === editorText) {
      toast.info('Новых данных CRM для подстановки нет');
      return;
    }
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
    let saveStarted = false;
    try {
      localStorage.setItem(BANK_STORAGE_KEY, JSON.stringify(bank));
      const pdfData = { ...data, sections: sectionsFromEditorText(editorText, sections) };
      const pdfBlob = generateContractPdf(pdfData);
      const pdfName = makeContractFileName(pdfData);
      const docxBlob = await generateContractDocx(pdfData, pdfData.sections);
      const files = [
        { blob: pdfBlob, fileName: pdfName, mimeType: 'application/pdf' },
        { blob: docxBlob, fileName: pdfName.replace(/\.pdf$/i, '.docx'), mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
      ];
      const fingerprint = JSON.stringify({ projectId: projectId ?? null, generationScope: generationScope ?? null, contract: pdfData });
      if (pendingSaveRef.current?.fingerprint !== fingerprint) {
        pendingSaveRef.current = { fingerprint, requestId: crypto.randomUUID() };
      }
      const requestId = pendingSaveRef.current.requestId;

      // The server commits both formats in one database transaction. Retain
      // requestId on errors so an unchanged retry returns the already-saved pair.
      if (onGenerated) {
        saveStarted = true;
        await onGenerated(files, requestId, fingerprint);
      } else if (projectId) {
        saveStarted = true;
        await saveContractFilePair({ entityType: 'project', entityId: projectId, projectId }, files, requestId, fingerprint);
        window.dispatchEvent(new CustomEvent('project-files-changed', { detail: { projectId: String(projectId) } }));
      } else {
        toast.error('Договор не сохранён: откройте конструктор из карточки проекта.');
        return;
      }
      pendingSaveRef.current = null;
      toast.success('Договор сформирован в PDF и Word');
      onOpenChange(false);
    } catch (e) {
      console.error('[ContractModal] generate failed', e);
      toast.error(contractSaveErrorMessage(e, saveStarted));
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

          <ContractObjectsFields objects={objects} onChange={patchObject} onAdd={addObject} onRemove={removeObject} />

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

          <ContractRequisitesSection
            bank={bank}
            entities={legalEntities}
            selectedEntityId={selectedLegalEntityId}
            loading={legalEntitiesState === 'loading'}
            showBank={showBank}
            state={legalEntitiesState}
            onSelectEntity={selectLegalEntity}
            onBankChange={setBank}
            onToggleBank={() => setShowBank((value) => !value)}
          />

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
            {busy ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />} Создать договор
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
