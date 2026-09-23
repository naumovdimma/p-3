import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Check, Clock3, RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import type { Employee } from '@/types/project';
import type { MonthlyProject } from '@/types/monthly-project';
import type { ObjectPassport } from '@/types/object-passport';
import type { MaintenanceVisit, MaintenanceVisitData, MaintenanceVisitStatus } from '@/types/maintenance-visit';
import { MAINTENANCE_VISIT_STATUS_LABELS } from '@/types/maintenance-visit';
import { maintenanceVisitsApi } from '@/services/maintenance-visits';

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

const GROUPS: Array<{ title: string; fields: Array<{ key: keyof MaintenanceVisitData; label: string; multiline?: boolean }> }> = [
  { title: 'ТО АПУ', fields: [
    { key: 'to_apu_equipment', label: 'Список оборудования АПУ', multiline: true },
    { key: 'to_apu_main_channel', label: 'Основной канал' },
    { key: 'to_apu_backup_channel', label: 'Резервный канал' },
    { key: 'to_apu_wipe', label: 'Протирка АПУ' },
    { key: 'to_apu_configs', label: 'Проверка конфигураций' },
    { key: 'to_apu_signal', label: 'Прохождение сигнала' },
    { key: 'to_apu_comment', label: 'Комментарий по АПУ', multiline: true },
  ] },
  { title: 'ТО РСПИ', fields: [
    { key: 'to_rspi_equipment', label: 'Список оборудования РСПИ', multiline: true },
    { key: 'to_rspi_fire', label: 'Пожарка' },
    { key: 'to_rspi_tandem', label: 'Тандем' },
    { key: 'to_rspi_ktso', label: 'КТСО' },
    { key: 'to_rspi_station_number', label: 'Номер станции' },
    { key: 'to_rspi_regulation', label: 'Постановка в регламент' },
    { key: 'to_rspi_wipe', label: 'Протирка РСПИ' },
    { key: 'to_rspi_activation', label: 'Сработка / активация' },
    { key: 'to_rspi_video', label: 'Видео сработки' },
    { key: 'to_rspi_battery', label: 'АКБ — сработка' },
    { key: 'to_rspi_logs', label: 'Проверка логов' },
    { key: 'to_rspi_log_seconds', label: 'Секунды логов' },
  ] },
  { title: 'Журналы и закрытие', fields: [
    { key: 'journal_copies', label: 'Экземпляры журнала' },
    { key: 'journal_photo', label: 'Фото журнала' },
    { key: 'second_journal', label: 'Заполнить 2 журнала' },
    { key: 'customer_representative', label: 'Представитель заказчика ФИО' },
    { key: 'closing_documents_accepted_by', label: 'Кто принял закрывающие' },
  ] },
];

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

export function MaintenanceVisitsTab({ object, monthly, engineers }: Props) {
  const [saved, setSaved] = useState<MaintenanceVisit | null>(null);
  const [draft, setDraft] = useState<MaintenanceVisit | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const emptyVisit = (): MaintenanceVisit => ({
    id: '',
    object_id: object.id,
    monthly_project_id: monthly[0]?.id ?? null,
    engineer_employee_id: object.responsible_engineer_id ?? null,
    visit_date: null,
    status: 'draft',
    data: {},
    last_changed_fields: [],
    files: [],
  });

  useEffect(() => {
    setLoading(true);
    setSaved(null);
    setDraft(null);
    maintenanceVisitsApi.list(object.id).then(rows => {
      const row = rows[0] ?? null;
      setSaved(row);
      setDraft(row ? { ...row, data: { ...row.data } } : emptyVisit());
    }).catch(() => toast.error('Не удалось загрузить результаты ТО')).finally(() => setLoading(false));
  }, [object.id, monthly, object.responsible_engineer_id]);

  const updateDraft = (patch: Partial<MaintenanceVisit>) => {
    setDraft(prev => prev ? { ...prev, ...patch } : prev);
  };

  const updateData = (key: keyof MaintenanceVisitData, value: string | string[]) => {
    setDraft(prev => prev ? { ...prev, data: { ...prev.data, [key]: value } } : prev);
  };

  const persistDraft = async (): Promise<MaintenanceVisit | undefined> => {
    if (!draft) return undefined;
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
      setSaved(result);
      setDraft({ ...result, data: { ...result.data } });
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
    if (saved) setDraft({ ...saved, data: { ...saved.data } });
    else setDraft(emptyVisit());
  };

  const upload = async (category: string, key: keyof MaintenanceVisitData, files: FileList | null) => {
    if (!draft || !files?.length) return;
    const visit = await ensureSavedBeforeUpload();
    if (!visit) return;
    const uploadedNames: string[] = [];
    for (const file of Array.from(files)) {
      try {
        const uploaded = await maintenanceVisitsApi.uploadFile(visit.id, file, category);
        uploadedNames.push(uploaded.original_name || file.name);
      } catch {
        toast.error(`Не удалось загрузить ${file.name}`);
      }
    }
    if (uploadedNames.length) {
      const oldNames = Array.isArray(draft.data[key]) ? draft.data[key] as string[] : [];
      updateData(key, [...oldNames, ...uploadedNames]);
      toast.success('Файл добавлен. Нажмите «Сохранить результаты»');
    }
  };

  if (loading) return <p className="typo-descriptor">Загружаю результаты ТО…</p>;
  if (!draft) return null;

  const isDirty = saved
    ? JSON.stringify(saved) !== JSON.stringify(draft)
    : Boolean(draft.visit_date)
      || draft.engineer_employee_id !== (object.responsible_engineer_id ?? null)
      || draft.monthly_project_id !== (monthly[0]?.id ?? null)
      || Object.values(draft.data).some(value => value !== '' && value !== undefined && value !== null);

  return <div className="space-y-4">
    <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {saved?.last_saved_at && <span className="text-xs text-muted-foreground flex items-center gap-1"><Clock3 size={13} /> Последнее сохранение: {new Date(saved.last_saved_at).toLocaleString('ru-RU')}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={saveResults} disabled={saving || !isDirty}><Save size={15} className="mr-1.5" />{saving ? 'Сохраняю…' : 'Сохранить результаты'}</Button>
          <Button variant="ghost" onClick={discardChanges} disabled={!isDirty}><RotateCcw size={15} className="mr-1.5" />Отменить</Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Поля заполняются постепенно после каждого выезда. Данные сохраняются в объекте и дополняются, а не создаются заново по месяцам.</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="space-y-1.5"><Label className="typo-descriptor">Дата последнего выезда</Label><Input type="date" value={draft.visit_date ?? ''} onChange={e => updateDraft({ visit_date: e.target.value })} /></div>
        <div className="space-y-1.5"><Label className="typo-descriptor">Монтажник / инженер</Label><Select value={draft.engineer_employee_id ?? 'none'} onValueChange={v => updateDraft({ engineer_employee_id: v === 'none' ? null : v })}><SelectTrigger><SelectValue placeholder="Не назначен" /></SelectTrigger><SelectContent><SelectItem value="none">Не назначен</SelectItem>{engineers.map(e => <SelectItem key={e.id} value={String(e.id)}>{e.name}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-1.5"><Label className="typo-descriptor">Связанная ежемесячная услуга</Label><Select value={draft.monthly_project_id ?? 'none'} onValueChange={v => updateDraft({ monthly_project_id: v === 'none' ? null : v })}><SelectTrigger><SelectValue placeholder="Не выбрана" /></SelectTrigger><SelectContent><SelectItem value="none">Не выбрана</SelectItem>{monthly.map(m => <SelectItem key={m.id} value={m.id}>{m.request_number} · {m.title}</SelectItem>)}</SelectContent></Select></div>
      </div>
      <div className="flex items-center gap-2"><Label className="typo-descriptor">Статус</Label><Select value={draft.status} onValueChange={v => updateDraft({ status: v as MaintenanceVisitStatus })}><SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(MAINTENANCE_VISIT_STATUS_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
    </div>

    <Field label="Контакты на объекте" value={valueAsText(draft.data.contacts)} onChange={v => updateData('contacts', v)} changed={draft.last_changed_fields.includes('contacts')} multiline />
    {GROUPS.map(group => <Section key={group.title} title={group.title}><div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{group.fields.map(f => <Field key={String(f.key)} label={f.label} value={valueAsText(draft.data[f.key])} onChange={v => updateData(f.key, v)} changed={draft.last_changed_fields.includes(String(f.key))} multiline={f.multiline} />)}</div>{(group.title === 'ТО АПУ' || group.title === 'ТО РСПИ' || group.title === 'Журналы и закрытие') && <div><Label className="typo-descriptor">Файлы и фото</Label><Input className="mt-1.5" type="file" multiple onChange={e => void upload(group.title, group.title === 'ТО АПУ' ? 'to_apu_photos' : group.title === 'ТО РСПИ' ? 'to_rspi_files' : 'closing_files', e.target.files)} /><div className="text-xs text-muted-foreground mt-1">Файлы загружаются в результаты ТО.</div></div>}</Section>)}
    <Section title="Комментарии"><div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{NOTES.map(n => <Field key={String(n.key)} label={n.label} value={valueAsText(draft.data[n.key])} onChange={v => updateData(n.key, v)} changed={draft.last_changed_fields.includes(String(n.key))} multiline />)}</div></Section>
    <div className="flex items-center gap-2 text-xs text-muted-foreground"><Check size={14} /> Поля, заполненные в последних результатах, подсвечиваются до следующего обновления.</div>
  </div>;
}
