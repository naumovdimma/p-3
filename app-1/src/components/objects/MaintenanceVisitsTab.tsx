import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Check, Clock3, Plus, RotateCcw, Save } from 'lucide-react';
import { MAINTENANCE_VISIT_STATUS_LABELS } from '@/types/maintenance-visit';
import { toast } from 'sonner';
import type { Employee } from '@/types/project';
import type { MonthlyProject } from '@/types/monthly-project';
import type { ObjectPassport } from '@/types/object-passport';
import type { MaintenanceVisit, MaintenanceVisitData, MaintenanceVisitFile } from '@/types/maintenance-visit';
import { maintenanceVisitsApi } from '@/services/maintenance-visits';
import {
  MaintenanceVisitFileUpload,
  MaintenanceVisitSystemsForm,
  type MaintenanceVisitUploadCategory,
  type MaintenanceVisitUploadField,
} from './MaintenanceVisitSystemsForm';

interface Props {
  object: ObjectPassport;
  monthly: MonthlyProject[];
  engineers: Employee[];
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="rounded-xl border border-border bg-card p-4 space-y-3"><h3 className="typo-h3 font-medium">{title}</h3>{children}</section>;
}

function Field({ label, value, onChange, changed, multiline = false, placeholder }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  changed?: boolean;
  multiline?: boolean;
  placeholder?: string;
}) {
  const className = changed ? 'border-amber-400 bg-amber-50/60 dark:bg-amber-950/20' : '';
  return <div className="space-y-1.5"><Label className="typo-descriptor">{label}</Label>{multiline
    ? <Textarea className={className} rows={3} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} />
    : <Input className={className} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} />}</div>;
}

const NOTES: Array<{ key: keyof MaintenanceVisitData; label: string }> = [
  { key: 'note_for_self', label: 'Для себя' },
  { key: 'note_for_technical_department', label: 'Для технического отдела' },
  { key: 'note_for_admin_department', label: 'Для административного отдела' },
  { key: 'note_for_director', label: 'Директору' },
];

const valueAsText = (value: unknown): string => Array.isArray(value) ? value.join('\n') : String(value ?? '');

function changedFieldsBetween(saved: MaintenanceVisit, draft: MaintenanceVisit): string[] {
  const fields = new Set(saved.last_changed_fields ?? []);
  const allKeys = new Set([...Object.keys(saved.data ?? {}), ...Object.keys(draft.data ?? {})]);
  allKeys.forEach(key => {
    if (JSON.stringify(saved.data?.[key]) !== JSON.stringify(draft.data?.[key])) fields.add(key);
  });
  if (saved.visit_date !== draft.visit_date) fields.add('visit_date');
  if (saved.engineer_employee_id !== draft.engineer_employee_id) fields.add('engineer_employee_id');
  if (saved.monthly_project_id !== draft.monthly_project_id) fields.add('monthly_project_id');
  if (saved.status !== draft.status) fields.add('status');
  return [...fields];
}

function createEmptyVisit(
  objectId: ObjectPassport['id'],
  defaultEngineerId: ObjectPassport['responsible_engineer_id'],
): MaintenanceVisit {
  return {
    id: '',
    object_id: objectId,
    monthly_project_id: null,
    engineer_employee_id: defaultEngineerId ?? null,
    visit_date: null,
    status: 'draft',
    data: {},
    last_changed_fields: [],
    files: [],
  };
}

export function MaintenanceVisitsTab({ object, monthly, engineers }: Props) {
  const [saved, setSaved] = useState<MaintenanceVisit | null>(null);
  const [history, setHistory] = useState<MaintenanceVisit[]>([]);
  const [draft, setDraft] = useState<MaintenanceVisit | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingCategory, setUploadingCategory] = useState<MaintenanceVisitUploadCategory | null>(null);

  const contracts = monthly.filter(m => String(m.object_id) === String(object.id)
    || m.addresses.some(a => String(a.object_id) === String(object.id)));

  const selectVisit = (row: MaintenanceVisit | null) => {
    setSaved(row);
    setDraft(row ? { ...row, data: { ...row.data } } : createEmptyVisit(object.id, object.responsible_engineer_id));
  };

  const remember = (row: MaintenanceVisit) => {
    setHistory(prev => [row, ...prev.filter(v => v.id !== row.id)].sort((a, b) =>
      (b.visit_date ?? '').localeCompare(a.visit_date ?? '') || Number(b.id) - Number(a.id)));
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setHistory([]);
    setSaved(null);
    setDraft(null);
    maintenanceVisitsApi.list(object.id).then(rows => {
      if (!active) return;
      rows.sort((a, b) => (b.visit_date ?? '').localeCompare(a.visit_date ?? '') || Number(b.id) - Number(a.id));
      setHistory(rows);
      const row = rows[0] ?? null;
      setSaved(row);
      setDraft(row ? { ...row, data: { ...row.data } } : createEmptyVisit(object.id, object.responsible_engineer_id));
    }).catch(() => { if (active) toast.error('Не удалось загрузить результаты ТО'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [object.id, object.responsible_engineer_id]);

  const updateDraft = (patch: Partial<MaintenanceVisit>) => {
    setDraft(prev => prev ? { ...prev, ...patch } : prev);
  };

  const updateData = (key: keyof MaintenanceVisitData, value: string | boolean | string[]) => {
    setDraft(prev => prev ? { ...prev, data: { ...prev.data, [key]: value } } : prev);
  };

  const persistDraft = async (): Promise<MaintenanceVisit | undefined> => {
    if (!draft) return undefined;
    if (!draft.visit_date) {
      toast.error('Укажите дату выезда');
      return undefined;
    }
    const lastChangedFields = saved
      ? changedFieldsBetween(saved, draft)
      : Object.keys(draft.data).filter(key => draft.data[key] !== '' && draft.data[key] !== undefined && draft.data[key] !== null);
    try {
      const result = saved
        ? await maintenanceVisitsApi.update(saved.id, {
            monthly_project_id: draft.monthly_project_id,
            engineer_employee_id: draft.engineer_employee_id,
            visit_date: draft.visit_date,
            status: draft.status === 'draft' ? 'in_progress' : draft.status,
            data: draft.data,
            last_changed_fields: lastChangedFields,
          })
        : await maintenanceVisitsApi.create({
            object_id: object.id,
            monthly_project_id: draft.monthly_project_id,
            engineer_employee_id: draft.engineer_employee_id,
            visit_date: draft.visit_date ?? undefined,
            status: draft.status === 'draft' ? 'in_progress' : draft.status,
            data: draft.data,
          });
      remember(result);
      selectVisit(result);
      return result;
    } catch {
      toast.error('Не удалось сохранить результаты ТО');
      return undefined;
    }
  };

  const saveResults = async () => {
    if (!draft) return;
    setSaving(true);
    const result = await persistDraft();
    if (result) toast.success('Результаты ТО сохранены');
    setSaving(false);
  };

  const ensureSavedBeforeUpload = async (): Promise<MaintenanceVisit | undefined> => {
    if (saved) return saved;
    setSaving(true);
    const result = await persistDraft();
    setSaving(false);
    return result;
  };

  const discardChanges = () => {
    selectVisit(saved ?? history[0] ?? null);
  };

  const upload = async (category: MaintenanceVisitUploadCategory, key: MaintenanceVisitUploadField, files: File[]) => {
    if (!draft || !files?.length) return;
    const visit = await ensureSavedBeforeUpload();
    if (!visit) return;
    setUploadingCategory(category);
    const uploadedFiles: MaintenanceVisitFile[] = [];
    try {
      for (const file of files) {
        try {
          const uploaded = await maintenanceVisitsApi.uploadFile(visit.id, file, key);
          uploadedFiles.push(uploaded);
        } catch {
          toast.error(`Не удалось загрузить ${file.name}`);
        }
      }
      if (uploadedFiles.length) {
        const latestVisit = (await maintenanceVisitsApi.list(object.id).catch(() => null))?.find(row => row.id === visit.id);
        if (latestVisit) {
          remember(latestVisit);
          setSaved(latestVisit);
          setDraft(prev => prev ? {
            ...prev,
            last_saved_at: latestVisit.last_saved_at,
            last_saved_by_employee_id: latestVisit.last_saved_by_employee_id,
            last_saved_by_name: latestVisit.last_saved_by_name,
          } : prev);
        }
        const files = latestVisit?.files ?? [...(visit.files ?? []), ...uploadedFiles];
        setDraft(prev => prev ? { ...prev, files } : prev);
        if (!latestVisit) {
          const updated = { ...visit, files };
          remember(updated);
          setSaved(updated);
        }
        toast.success(uploadedFiles.length === 1 ? 'Файл загружен' : `Загружено файлов: ${uploadedFiles.length}`);
      }
    } finally {
      setUploadingCategory(null);
    }
  };

  if (loading) return <p className="typo-descriptor">Загружаю результаты ТО…</p>;
  if (!draft) return null;

  const isDirty = saved
    ? JSON.stringify(saved) !== JSON.stringify(draft)
    : Boolean(draft.visit_date)
      || draft.engineer_employee_id !== (object.responsible_engineer_id ?? null)
      || Boolean(draft.monthly_project_id)
      || draft.status !== 'draft'
      || Object.values(draft.data).some(value => value !== '' && value !== undefined && value !== null);

  const busy = saving || !!uploadingCategory;
  const canSwitch = !busy && !isDirty;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-end gap-2">
      <div className="min-w-0 flex-1 space-y-1.5">
        <Label>История выездов · {history.length}</Label>
        <Select disabled={!canSwitch || !history.length} value={saved?.id ?? 'new'}
          onValueChange={id => selectVisit(history.find(v => v.id === id) ?? null)}>
          <SelectTrigger aria-label="История выездов"><SelectValue /></SelectTrigger>
          <SelectContent>
            {!saved && <SelectItem value="new">Новый выезд</SelectItem>}
            {history.map(v => (
              <SelectItem key={v.id} value={v.id}>
                {v.visit_date?.split('-').reverse().join('.') || 'Без даты'} · {v.engineer_name || 'Без исполнителя'} · №{v.id}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button variant="outline" disabled={!canSwitch || !saved} onClick={() => selectVisit(null)}>
        <Plus size={15} className="mr-1" />Новый выезд
      </Button>
    </div>
    <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {saved?.last_saved_at && <span className="text-xs text-muted-foreground flex items-center gap-1"><Clock3 size={13} /> Последнее сохранение: {new Date(saved.last_saved_at).toLocaleString('ru-RU')} · Внёс: {saved.last_saved_by_name || 'автор не указан'}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={saveResults} disabled={busy || !isDirty}><Save size={15} className="mr-1.5" />{saving ? 'Сохраняю…' : 'Сохранить результаты'}</Button>
          <Button variant="ghost" onClick={discardChanges} disabled={busy || (!isDirty && (!!saved || !history.length))}><RotateCcw size={15} className="mr-1.5" />Отменить</Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Для каждого выезда создавайте отдельную анкету. Сохранение обновляет только выбранную запись.</p>
      {draft.legacy_merged && <p className="text-xs text-amber-700">Старая сводная анкета. В ней могут быть материалы нескольких выездов.</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5"><Label className="typo-descriptor" htmlFor="visit-date">Дата выезда</Label><Input id="visit-date" type="date" disabled={!!saved?.visit_date} value={draft.visit_date ?? ''} onChange={e => updateDraft({ visit_date: e.target.value })} /></div>
        <div className="space-y-1.5"><Label className="typo-descriptor">Статус анкеты</Label>
          <Select value={draft.status} onValueChange={v => updateDraft({ status: v as MaintenanceVisit['status'] })}>
            <SelectTrigger aria-label="Статус анкеты"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(MAINTENANCE_VISIT_STATUS_LABELS).filter(([key]) =>
                key === draft.status || key === 'in_progress' || key === 'submitted').map(([key, label]) =>
                <SelectItem key={key} value={key}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5"><Label className="typo-descriptor">Договор ТО</Label>
          <Select value={draft.monthly_project_id ?? 'auto'} onValueChange={v => updateDraft({ monthly_project_id: v === 'auto' ? null : v })}>
            <SelectTrigger aria-label="Договор ТО"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">По объекту и дате выезда</SelectItem>
              {draft.monthly_project_id && !contracts.some(p => p.id === draft.monthly_project_id) && (
                <SelectItem value={draft.monthly_project_id}>Договор №{draft.monthly_project_id}</SelectItem>
              )}
              {contracts.map(p => <SelectItem key={p.id} value={p.id}>{p.title} · №{p.id}</SelectItem>)}
            </SelectContent>
          </Select>
          {saved && !draft.monthly_project_id && <p className="text-xs text-amber-700">Выезд не привязан к циклу. Проверьте дату и выберите договор объекта.</p>}
        </div>
        <div className="space-y-1.5"><Label className="typo-descriptor">Монтажник / инженер</Label><Select value={draft.engineer_employee_id ?? 'none'} onValueChange={v => updateDraft({ engineer_employee_id: v === 'none' ? null : v })}><SelectTrigger><SelectValue placeholder="Не назначен" /></SelectTrigger><SelectContent><SelectItem value="none">Не назначен</SelectItem>{engineers.map(e => <SelectItem key={e.id} value={String(e.id)}>{e.name}</SelectItem>)}</SelectContent></Select></div>
      </div>
    </div>

    <MaintenanceVisitSystemsForm
      data={draft.data}
      changedFields={draft.last_changed_fields}
      files={draft.files ?? []}
      uploadingCategory={uploadingCategory}
      onUpdate={updateData}
      onUpload={(category, field, files) => void upload(category, field, files)}
    />
    <Section title="Журналы и закрытие">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Экземпляры журнала" value={valueAsText(draft.data.journal_copies)} onChange={v => updateData('journal_copies', v)} changed={draft.last_changed_fields.includes('journal_copies')} />
        <Field label="Представитель заказчика ФИО" value={valueAsText(draft.data.customer_representative)} onChange={v => updateData('customer_representative', v)} changed={draft.last_changed_fields.includes('customer_representative')} />
        <MaintenanceVisitFileUpload
          label="Заполнить 2 журнала"
          category="Журналы и закрытие"
          field="second_journal"
          files={draft.files ?? []}
          importedNames={Array.isArray(draft.data.second_journal) ? draft.data.second_journal : []}
          uploading={uploadingCategory === 'Журналы и закрытие'}
          onUpload={upload}
        />
        <MaintenanceVisitFileUpload
          label="Фото журнала"
          category="Журналы и закрытие"
          field="journal_photo"
          files={draft.files ?? []}
          importedNames={Array.isArray(draft.data.journal_photo) ? draft.data.journal_photo : []}
          uploading={uploadingCategory === 'Журналы и закрытие'}
          onUpload={upload}
        />
        <Field label="Кто принял закрывающие" value={valueAsText(draft.data.closing_documents_accepted_by)} onChange={v => updateData('closing_documents_accepted_by', v)} changed={draft.last_changed_fields.includes('closing_documents_accepted_by')} />
      </div>
      <MaintenanceVisitFileUpload
        label="Протоколы измерений"
        category="Журналы и закрытие"
        field="protocol"
        files={draft.files ?? []}
        importedNames={[]}
        uploading={uploadingCategory === 'Журналы и закрытие'}
        onUpload={upload}
      />
      <MaintenanceVisitFileUpload
        label="Файлы закрытия"
        category="Журналы и закрытие"
        field="closing_files"
        files={draft.files ?? []}
        importedNames={draft.data.closing_files ?? []}
        uploading={uploadingCategory === 'Журналы и закрытие'}
        onUpload={upload}
      />
    </Section>
    <Section title="Комментарии"><div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{NOTES.map(n => <Field key={String(n.key)} label={n.label} value={valueAsText(draft.data[n.key])} onChange={v => updateData(n.key, v)} changed={draft.last_changed_fields.includes(String(n.key))} multiline />)}</div></Section>
    <div className="flex items-center gap-2 text-xs text-muted-foreground"><Check size={14} /> Поля, заполненные в последних результатах, подсвечиваются до следующего обновления.</div>
  </div>;
}
