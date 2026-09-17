import { useEffect, useMemo, useState } from 'react';
import { Building2, Plus, Pencil, Trash2, Star, Hash, Landmark } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter,
} from '@/components/ui/sheet';
import { toast } from 'sonner';
import {
  legalEntitiesApi, subscribeLegalEntities, type LegalEntity,
} from '@/services/legal-entities';
import { cpTemplates, documentTemplatesApi, subscribeDocumentTemplates, type DocumentTemplateMetadata } from '@/services/document-templates';

const EMPTY: Omit<LegalEntity, 'id'> = {
  name: '', full_name: '', inn: '', kpp: '', ogrn: '', address: '',
  phone: '', email: '', bank_name: '', bik: '', account: '', corr_account: '',
  signer_title: '', signer_name: '', vat_note: '', note: '',
};

function Field({
  label, value, onChange, placeholder, mono,
}: { label: string; value?: string; onChange: (v: string) => void; placeholder?: string; mono?: boolean }) {
  return (
    <div className="space-y-1.5">
      <Label className="typo-descriptor">{label}</Label>
      <Input
        className={`h-9 text-sm ${mono ? 'font-mono' : ''}`}
        value={value ?? ''}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export function LegalEntitiesSection({ search = '' }: { search?: string }) {
  const [list, setList] = useState<LegalEntity[]>(() => legalEntitiesApi.list());
  const [editing, setEditing] = useState<LegalEntity | null>(null);
  const [draft, setDraft] = useState<Omit<LegalEntity, 'id'>>(EMPTY);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [templates, setTemplates] = useState<DocumentTemplateMetadata[]>(() => documentTemplatesApi.list());

  useEffect(() => {
    const unsubscribe = subscribeLegalEntities(() => setList(legalEntitiesApi.list()));
    const unsubscribeTemplates = subscribeDocumentTemplates(() => setTemplates(documentTemplatesApi.list()));
    legalEntitiesApi.load().catch(() => setError('Не удалось загрузить справочник юр. лиц')).finally(() => setLoading(false));
    documentTemplatesApi.load().catch(() => undefined);
    return () => { unsubscribe(); unsubscribeTemplates(); };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((e) =>
      [e.name, e.full_name, e.inn, e.ogrn, e.bank_name, e.bik].some((v) => (v || '').toLowerCase().includes(q)),
    );
  }, [list, search]);

  const startCreate = () => {
    setEditing(null);
    setDraft(EMPTY);
    setOpen(true);
  };

  const startEdit = (e: LegalEntity) => {
    setEditing(e);
    const { id, ...rest } = e;
    setDraft({ ...EMPTY, ...rest });
    setOpen(true);
  };

  const save = () => {
    if (!draft.name.trim() || !draft.inn.trim()) {
      toast.error('Укажите наименование и ИНН');
      return;
    }
    if (editing) legalEntitiesApi.update(editing.id, draft);
    else legalEntitiesApi.create(draft);
    toast.success(editing ? 'Юр. лицо обновлено' : 'Юр. лицо добавлено');
    setOpen(false);
  };

  const remove = (e: LegalEntity) => {
    legalEntitiesApi.remove(e.id);
    toast.success('Юр. лицо удалено');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="typo-h2 flex items-center gap-2"><Building2 size={18} /> Юр. лица и реквизиты</h2>
          <p className="typo-descriptor mt-1">
            Данные используются в документах: КП, договорах, счетах и актах. Юр. лицо со звёздочкой подставляется по умолчанию.
          </p>
        </div>
        <Button className="gap-1.5 shrink-0" onClick={startCreate}><Plus size={14} /> Добавить</Button>
      </div>

      {loading && <p className="typo-descriptor">Загрузка справочника…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {filtered.map((e) => (
          <div key={e.id} className="rounded-xl border border-border bg-card p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="typo-text font-medium truncate">{e.name}</span>
                  {e.is_default && <Star size={13} className="text-primary shrink-0" />}
                </div>
                {e.full_name && <p className="typo-descriptor truncate">{e.full_name}</p>}
                <Badge variant="secondary" className="mt-1 text-[11px] font-normal">
                  {cpTemplates(templates).find((template) => String(template.id) === String(e.document_template_id))?.name
                    ?? 'Шаблон КП: универсальный формат'}
                </Badge>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {!e.is_default && (
                  <Button variant="ghost" size="icon" className="h-7 w-7"
                    title="Сделать основным"
                    onClick={() => legalEntitiesApi.update(e.id, { is_default: true })}>
                    <Star size={13} />
                  </Button>
                )}
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => startEdit(e)}>
                  <Pencil size={13} />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => remove(e)}>
                  <Trash2 size={13} />
                </Button>
              </div>
            </div>

            <div className="typo-descriptor space-y-1">
              <div className="flex items-center gap-1.5">
                <Hash size={12} />
                <span className="font-mono">ИНН {e.inn || '—'}</span>
                {e.kpp && <span className="font-mono">· КПП {e.kpp}</span>}
                {e.ogrn && <span className="font-mono">· ОГРН {e.ogrn}</span>}
              </div>
              {(e.bank_name || e.bik || e.account) && (
                <div className="flex items-start gap-1.5">
                  <Landmark size={12} className="mt-0.5" />
                  <span className="font-mono break-all">
                    {[e.bank_name, e.bik ? `БИК ${e.bik}` : '', e.account ? `р/с ${e.account}` : '']
                      .filter(Boolean).join(' · ')}
                  </span>
                </div>
              )}
              {e.address && <p>{e.address}</p>}
              {e.vat_note && <Badge variant="secondary" className="text-[11px]">{e.vat_note}</Badge>}
            </div>
          </div>
        ))}
        {!loading && !error && filtered.length === 0 && <p className="typo-descriptor">Опубликованных юр. лиц пока нет</p>}
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full sm:max-w-[620px] overflow-y-auto scrollbar-thin">
          <SheetHeader>
            <SheetTitle>{editing ? 'Редактирование юр. лица' : 'Новое юр. лицо'}</SheetTitle>
            <SheetDescription>Реквизиты подставляются в бланки документов</SheetDescription>
          </SheetHeader>

          <div className="space-y-4 mt-4">
            <Field label="Краткое наименование *" value={draft.name} placeholder="ООО «Р-3 ГРУП»"
              onChange={(v) => setDraft({ ...draft, name: v })} />
            <Field label="Полное наименование" value={draft.full_name}
              placeholder="Общество с ограниченной ответственностью «Р-3 ГРУП»"
              onChange={(v) => setDraft({ ...draft, full_name: v })} />

            <Separator />
            <div className="grid grid-cols-3 gap-3">
              <Field label="ИНН *" mono value={draft.inn} onChange={(v) => setDraft({ ...draft, inn: v })} />
              <Field label="КПП" mono value={draft.kpp} onChange={(v) => setDraft({ ...draft, kpp: v })} />
              <Field label="ОГРН" mono value={draft.ogrn} onChange={(v) => setDraft({ ...draft, ogrn: v })} />
            </div>
            <Field label="Юридический адрес" value={draft.address}
              onChange={(v) => setDraft({ ...draft, address: v })} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Телефон" value={draft.phone} onChange={(v) => setDraft({ ...draft, phone: v })} />
              <Field label="E-mail" value={draft.email} onChange={(v) => setDraft({ ...draft, email: v })} />
            </div>

            <Separator />
            <p className="typo-section-label">Банковские реквизиты</p>
            <Field label="Банк" value={draft.bank_name} onChange={(v) => setDraft({ ...draft, bank_name: v })} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="БИК" mono value={draft.bik} onChange={(v) => setDraft({ ...draft, bik: v })} />
              <Field label="Расчётный счёт" mono value={draft.account}
                onChange={(v) => setDraft({ ...draft, account: v })} />
            </div>
            <Field label="Корр. счёт" mono value={draft.corr_account}
              onChange={(v) => setDraft({ ...draft, corr_account: v })} />

            <Separator />
            <p className="typo-section-label">Подписант и налоги</p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Должность" value={draft.signer_title} placeholder="Генеральный директор"
                onChange={(v) => setDraft({ ...draft, signer_title: v })} />
              <Field label="ФИО" value={draft.signer_name} placeholder="Иванов Иван Иванович"
                onChange={(v) => setDraft({ ...draft, signer_name: v })} />
            </div>
            <Field label="НДС" value={draft.vat_note} placeholder="Плательщик НДС 5%"
              onChange={(v) => setDraft({ ...draft, vat_note: v })} />
            <Field label="Примечание" value={draft.note} onChange={(v) => setDraft({ ...draft, note: v })} />

            <Separator />
            <div className="space-y-1.5">
              <Label className="typo-descriptor">Шаблон оформления КП</Label>
              <Select
                value={draft.document_template_id ?? 'fallback'}
                onValueChange={(value) => setDraft({ ...draft, document_template_id: value === 'fallback' ? undefined : value })}
              >
                <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Универсальный формат" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="fallback">Без привязки — универсальный формат</SelectItem>
                  {cpTemplates(templates).map((template) => (
                    <SelectItem key={String(template.id)} value={String(template.id)}>{template.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="typo-descriptor text-xs">При выборе этого юр. лица в КП будет автоматически использован данный формат.</p>
            </div>
          </div>

          <SheetFooter className="mt-6">
            <Button variant="outline" onClick={() => setOpen(false)}>Отмена</Button>
            <Button onClick={save}>Сохранить</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
