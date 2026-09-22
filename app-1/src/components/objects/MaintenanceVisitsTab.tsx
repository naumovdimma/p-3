import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Upload, Plus, Clock3 } from 'lucide-react';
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

const EMPTY_DATA: MaintenanceVisitData = {};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="rounded-xl border border-border bg-card p-4 space-y-3"><h3 className="typo-h3 font-medium">{title}</h3>{children}</section>;
}

function Field({ label, value, onChange, changed, multiline = false, placeholder }: {
  label: string; value: string; onChange: (value: string) => void; changed?: boolean; multiline?: boolean; placeholder?: string;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const className = changed ? 'border-amber-400 bg-amber-50/60 dark:bg-amber-950/20' : '';
  return <div className="space-y-1.5"><Label className="typo-descriptor">{label}</Label>{multiline
    ? <Textarea className={className} rows={3} value={draft} placeholder={placeholder} onChange={e => setDraft(e.target.value)} onBlur={() => onChange(draft)} />
    : <Input className={className} value={draft} placeholder={placeholder} onChange={e => setDraft(e.target.value)} onBlur={() => onChange(draft)} />}</div>;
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

export function MaintenanceVisitsTab({ object, monthly, engineers }: Props) {
  const [visits, setVisits] = useState<MaintenanceVisit[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [loading, setLoading] = useState(true);
  const current = useMemo(() => visits.find(v => v.id === selectedId) ?? visits[0], [visits, selectedId]);

  useEffect(() => {
    setLoading(true);
    maintenanceVisitsApi.list(object.id).then(rows => {
      setVisits(rows);
      setSelectedId(rows[0]?.id);
    }).catch(() => toast.error('Не удалось загрузить записи ТО')).finally(() => setLoading(false));
  }, [object.id]);

  const createVisit = async () => {
    try {
      const row = await maintenanceVisitsApi.create({
        object_id: object.id,
        monthly_project_id: monthly[0]?.id,
        engineer_employee_id: object.responsible_engineer_id,
        visit_date: new Date().toISOString().slice(0, 10),
        status: 'in_progress',
        data: EMPTY_DATA,
      });
      setVisits(prev => [row, ...prev]);
      setSelectedId(row.id);
    } catch { toast.error('Не удалось создать запись ТО'); }
  };

  const save = async (patch: Partial<MaintenanceVisit>, changedField?: string) => {
    if (!current) return;
    const fields = changedField && !current.last_changed_fields.includes(changedField)
      ? [...current.last_changed_fields, changedField]
      : current.last_changed_fields;
    const next = { ...current, ...patch, last_changed_fields: fields } as MaintenanceVisit;
    setVisits(prev => prev.map(v => v.id === current.id ? next : v));
    try {
      const saved = await maintenanceVisitsApi.update(current.id, { ...patch, last_changed_fields: fields });
      setVisits(prev => prev.map(v => v.id === saved.id ? saved : v));
    } catch { toast.error('Не удалось сохранить запись ТО'); }
  };

  const updateData = (key: keyof MaintenanceVisitData, value: string) => {
    if (!current) return;
    void save({ data: { ...current.data, [key]: value }, status: 'in_progress' }, String(key));
  };

  const upload = async (category: string, key: keyof MaintenanceVisitData, files: FileList | null) => {
    if (!current || !files?.length) return;
    const uploaded: string[] = [];
    for (const file of Array.from(files)) {
      try { await maintenanceVisitsApi.uploadFile(current.id, file, category); uploaded.push(file.name); } catch { toast.error(`Не удалось загрузить ${file.name}`); }
    }
    if (uploaded.length) updateData(key, [...(Array.isArray(current.data[key]) ? current.data[key] as string[] : []), ...uploaded].join('\n'));
  };

  if (loading) return <p className="typo-descriptor">Загружаю записи ТО…</p>;
  if (!current) return <Section title="ТО на объекте"><p className="typo-descriptor">Записей ТО пока нет. Монтажник может создавать запись и заполнять её поэтапно.</p><Button onClick={createVisit}><Plus size={15} className="mr-1.5" />Создать запись ТО</Button></Section>;

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      {visits.map(v => <Button key={v.id} variant={v.id === current.id ? 'default' : 'outline'} size="sm" onClick={() => setSelectedId(v.id)}>{v.visit_date || 'Без даты'}</Button>)}
      <Button variant="outline" size="sm" onClick={createVisit}><Plus size={14} className="mr-1" />Новая запись</Button>
    </div>

    <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-3">
      <div className="flex flex-wrap items-center gap-2"><Badge variant="outline">{MAINTENANCE_VISIT_STATUS_LABELS[current.status]}</Badge>{current.last_saved_at && <span className="text-xs text-muted-foreground flex items-center gap-1"><Clock3 size={13} /> Последнее заполнение: {new Date(current.last_saved_at).toLocaleString('ru-RU')}</span>}</div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="space-y-1.5"><Label className="typo-descriptor">Дата выезда</Label><Input type="date" value={current.visit_date ?? ''} onChange={e => void save({ visit_date: e.target.value }, 'visit_date')} /></div>
        <div className="space-y-1.5"><Label className="typo-descriptor">Монтажник / инженер</Label><Select value={current.engineer_employee_id ?? 'none'} onValueChange={v => void save({ engineer_employee_id: v === 'none' ? null : v }, 'engineer_employee_id')}><SelectTrigger><SelectValue placeholder="Не назначен" /></SelectTrigger><SelectContent><SelectItem value="none">Не назначен</SelectItem>{engineers.map(e => <SelectItem key={e.id} value={String(e.id)}>{e.name}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-1.5"><Label className="typo-descriptor">Связанная ежемесячная услуга</Label><Select value={current.monthly_project_id ?? 'none'} onValueChange={v => void save({ monthly_project_id: v === 'none' ? null : v }, 'monthly_project_id')}><SelectTrigger><SelectValue placeholder="Не выбрана" /></SelectTrigger><SelectContent><SelectItem value="none">Не выбрана</SelectItem>{monthly.map(m => <SelectItem key={m.id} value={m.id}>{m.request_number} · {m.title}</SelectItem>)}</SelectContent></Select></div>
      </div>
      <div className="flex items-center gap-2"><Label className="typo-descriptor">Статус</Label><Select value={current.status} onValueChange={v => void save({ status: v as MaintenanceVisitStatus }, 'status')}><SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(MAINTENANCE_VISIT_STATUS_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
    </div>

    <Field label="Контакты на объекте" value={String(current.data.contacts ?? '')} onChange={v => updateData('contacts', v)} changed={current.last_changed_fields.includes('contacts')} multiline />
    {GROUPS.map(group => <Section key={group.title} title={group.title}><div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{group.fields.map(f => <Field key={String(f.key)} label={f.label} value={Array.isArray(current.data[f.key]) ? (current.data[f.key] as string[]).join('\n') : String(current.data[f.key] ?? '')} onChange={v => updateData(f.key, v)} changed={current.last_changed_fields.includes(String(f.key))} multiline={f.multiline} />)}</div>{(group.title === 'ТО АПУ' || group.title === 'ТО РСПИ' || group.title === 'Журналы и закрытие') && <div><Label className="typo-descriptor">Файлы и фото</Label><Input className="mt-1.5" type="file" multiple onChange={e => void upload(group.title, group.title === 'ТО АПУ' ? 'to_apu_photos' : group.title === 'ТО РСПИ' ? 'to_rspi_files' : 'closing_files', e.target.files)} /><div className="text-xs text-muted-foreground mt-1">Файлы сохраняются в этой записи ТО.</div></div>}</Section>)}
    <Section title="Комментарии"><div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{NOTES.map(n => <Field key={String(n.key)} label={n.label} value={String(current.data[n.key] ?? '')} onChange={v => updateData(n.key, v)} changed={current.last_changed_fields.includes(String(n.key))} multiline />)}</div></Section>
  </div>;
}
