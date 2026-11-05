import { useEffect, useMemo, useRef, useState } from 'react';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  MapPin, Plus, Trash2, Building2, Upload, FileText, ExternalLink, Repeat, Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import type {
  ObjectPassport, ObjectAttachmentCategory, ObjectSiteContact, ObjectEquipmentItem,
} from '@/types/object-passport';
import {
  OBJECT_STATUS_LABELS, SYSTEM_112_LABELS, ATTACHMENT_CATEGORY_LABELS,
  OBJECT_VERIFICATION_LABELS, daysUntil, TU_WARNING_DAYS,
} from '@/types/object-passport';
import { objectsApi } from '@/services/object-passports';
import { projectsApi, employeesApi } from '@/services/api';
import type { Employee } from '@/types/project';
import { getLeads } from '@/services/leads-data';
import { monthlyApi, subscribeMonthly } from '@/services/monthly-projects';
import type { Project } from '@/types/project';
import type { Lead } from '@/types/lead';
import {
  STATUS_LABELS as LEAD_STATUS_LABELS,
  CHANNEL_LABELS as LEAD_CHANNEL_LABELS,
} from '@/types/lead';
import type { MonthlyProject } from '@/types/monthly-project';
import {
  linkedProjectsFor, linkedMonthlyFor, linkedLeadsFor, monthlyStageLabel,
} from '@/services/object-links';
import { COLUMN_LABELS } from '@/types/kanban-guards';
import { useNavigate } from '@/lib/router-compat';
import { EntityComments } from '@/components/comments/EntityComments';
import { MaintenanceVisitsTab } from '@/components/objects/MaintenanceVisitsTab';
import { useRole } from '@/contexts/RoleContext';

interface Props {
  object: ObjectPassport | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Открыть связанный проект (если хост умеет) */
  onOpenProject?: (project: Project) => void;
}

const CATEGORIES: ObjectAttachmentCategory[] = [
  'bti_plans', 'photos_before', 'photos_after', 'as_built_drawings', 'protocols_112', 'other',
];

const statusTone: Record<ObjectPassport['status'], string> = {
  lead_inspection: 'bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))] border-[hsl(var(--status-info)/.2)]',
  under_construction: 'bg-[hsl(var(--status-warning-bg))] text-[hsl(var(--status-warning))] border-[hsl(var(--status-warning)/.2)]',
  active_service: 'bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success))] border-[hsl(var(--status-success)/.2)]',
  archived: 'bg-muted text-muted-foreground border-border',
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
      <h3 className="typo-h3 font-medium">{title}</h3>
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="typo-descriptor">{label}</Label>
      {children}
    </div>
  );
}

interface TimelineItem {
  id: string;
  kind: 'lead' | 'project' | 'monthly';
  date?: string;
  title: string;
  subtitle?: string;
  project?: Project;
  monthly?: MonthlyProject;
  lead?: Lead;
}

const TIMELINE_TONE: Record<TimelineItem['kind'], string> = {
  lead: 'bg-[hsl(var(--status-info))]',
  project: 'bg-primary',
  monthly: 'bg-[hsl(var(--status-success))]',
};

const TIMELINE_LABEL: Record<TimelineItem['kind'], string> = {
  lead: 'Лид',
  project: 'Проект',
  monthly: 'ТО',
};

const MONTHLY_PAYMENT_LABELS: Record<string, string> = {
  paid: 'оплачено',
  unpaid: 'не оплачено',
  overdue: 'просрочка',
};




export function ObjectPassportSheet({ object, open, onOpenChange, onOpenProject }: Props) {
  const { role } = useRole();
  const canEditObject = ['director', 'deputy_director', 'head_manager', 'object_manager', 'admin'].includes(role ?? '');
  const [draft, setDraft] = useState<ObjectPassport | null>(object);
  const [projects, setProjects] = useState<Project[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [monthly, setMonthly] = useState<MonthlyProject[]>(monthlyApi.list());
  const [engineers, setEngineers] = useState<Employee[]>([]);
  const [uploadCategory, setUploadCategory] = useState<ObjectAttachmentCategory>('bti_plans');
  const fileInput = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => { setDraft(object); }, [object]);

  useEffect(() => {
    if (!open) return;
    projectsApi.getAll().then(setProjects).catch(() => {});
    employeesApi.getAll().then(all => setEngineers(all.filter(e => e.is_active !== false && (['engineer', 'installation_team'].includes(e.role) || ['SuhovM', 'MashkovA'].includes(e.name))))).catch(() => {});
    getLeads().then(setLeads).catch(() => {});
    void monthlyApi.refresh();
    const unsub = subscribeMonthly(() => setMonthly(monthlyApi.list()));
    return unsub;
  }, [open]);

  const linkedProjects = useMemo(
    () => (draft ? linkedProjectsFor(draft, projects) : []),
    [projects, draft],
  );
  const linkedMonthly = useMemo(
    () => (draft ? linkedMonthlyFor(draft, monthly) : []),
    [monthly, draft],
  );

  /** Ближайший плановый цикл активной услуги, только для справки в карточке объекта. */
  const nearestMonthlyMaintenanceDate = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const dates = linkedMonthly
      .filter(m => m.lifecycle_state !== 'terminated' && m.lifecycle_state !== 'suspended')
      .flatMap(m => (m.cycles ?? []).map(c => c.billing_date).filter(Boolean))
      .map(date => date.slice(0, 10))
      .filter(date => date >= today)
      .sort();
    return dates[0];
  }, [linkedMonthly]);

  /** Лиды: прямая связь, связь через проект (в обе стороны) либо совпадение адреса. */
  const linkedLeads = useMemo(
    () => (draft ? linkedLeadsFor(draft, leads, linkedProjects) : []),
    [leads, linkedProjects, draft],
  );


  /** Единая хронология: лиды → проекты → договоры ТО. */
  const timeline = useMemo(() => {
    const items: TimelineItem[] = [];
    linkedLeads.forEach(l => items.push({
      id: `lead_${l.id}`,
      kind: 'lead',
      date: l.created_at,
      title: `Заявка ${l.request_number || ''}`.trim(),
      subtitle: [l.client_name, LEAD_STATUS_LABELS[l.status]].filter(Boolean).join(' · '),
      lead: l,
    }));
    linkedProjects.forEach(p => items.push({
      id: `project_${p.id}`,
      kind: 'project',
      date: p.created_at,
      title: p.title,
      subtitle: `Этап: ${COLUMN_LABELS[p.column] ?? p.column}`,
      project: p,
    }));
    linkedMonthly.forEach(m => items.push({
      id: `monthly_${m.id}`,
      kind: 'monthly',
      date: m.created_at,
      title: m.title,
      subtitle: `Договор ТО ${m.request_number || ''} · ${monthlyStageLabel(m.status)}`.trim(),
      monthly: m,
    }));
    return items.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
  }, [linkedLeads, linkedProjects, linkedMonthly]);

  /** Переходы к карточкам связанных сущностей. */
  const goToProject = (p: Project) => {
    if (onOpenProject) { onOpenProject(p); return; }
    onOpenChange(false);
    navigate(`/projects?project=${p.id}`);
  };
  const goToMonthly = (m: MonthlyProject) => {
    onOpenChange(false);
    navigate(`/monthly?monthlyProject=${m.id}`);
  };
  const goToLead = (l: Lead) => {
    onOpenChange(false);
    navigate(`/leads?lead=${l.id}`);
  };



  /** Файлы из связанных проектов, попадающие в паспорт автоматически */
  const projectAttachments = useMemo(
    () => draft?.attachments.filter(a => a.source_project_id) ?? [],
    [draft?.attachments],
  );

  if (!draft) return null;

  const save = async (patch: Partial<ObjectPassport>) => {
    if (!canEditObject) return;
    setDraft(prev => (prev ? { ...prev, ...patch } : prev));
    try {
      await objectsApi.update(draft.id, patch);
    } catch {
      toast.error('Не удалось сохранить изменения');
    }
  };

  const tuLeft = daysUntil(draft.tu_expiry_date);

  // ── Контакты ──
  const updateContact = (id: string, patch: Partial<ObjectSiteContact>) =>
    save({ contacts_on_site: draft.contacts_on_site.map(c => (c.id === id ? { ...c, ...patch } : c)) });
  const addContact = () =>
    save({
      contacts_on_site: [
        ...draft.contacts_on_site,
        { id: `c_${Date.now()}`, name: '', role: '', phone: '', email: '' },
      ],
    });
  const removeContact = (id: string) =>
    save({ contacts_on_site: draft.contacts_on_site.filter(c => c.id !== id) });

  // ── Оборудование ──
  const updateEquipment = (id: string, patch: Partial<ObjectEquipmentItem>) =>
    save({ equipment_list: draft.equipment_list.map(e => (e.id === id ? { ...e, ...patch } : e)) });
  const addEquipment = () =>
    save({
      equipment_list: [
        ...draft.equipment_list,
        { id: `e_${Date.now()}`, model: '', serial_number: '', install_date: '', warranty_until: '' },
      ],
    });
  const removeEquipment = (id: string) =>
    save({ equipment_list: draft.equipment_list.filter(e => e.id !== id) });

  const handleUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const f of Array.from(files)) {
      const res = await objectsApi.uploadAttachment(draft.id, f, uploadCategory);
      if (!res) { toast.error(`Не удалось загрузить ${f.name}`); continue; }
    }
    const fresh = await objectsApi.fetchById(draft.id);
    if (fresh) setDraft(fresh);
    toast.success('Файлы загружены в паспорт объекта');
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-[640px] p-0 flex flex-col gap-0">
        {/* Header */}
        <div className="px-5 py-4 border-b border-border shrink-0">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
              <Building2 size={18} className="text-primary" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="typo-h2 truncate">{draft.address || 'Без адреса'}</h2>
              <p className="typo-descriptor mt-0.5 truncate">
                {draft.client_name || 'Заказчик не указан'}
              </p>
            </div>
            <Badge variant="outline" className={cn('shrink-0', statusTone[draft.status])}>
              {OBJECT_STATUS_LABELS[draft.status]}
            </Badge>
            <Badge variant="outline" className={draft.verification_status === 'verified' ? 'border-emerald-300 text-emerald-700' : 'border-amber-300 text-amber-700'}>
              {OBJECT_VERIFICATION_LABELS[draft.verification_status]}
            </Badge>
          </div>
        </div>

        <Tabs defaultValue="general" className="flex-1 flex flex-col min-h-0">
          <div className="px-5 pt-3 shrink-0">
            <TabsList className="w-full justify-start overflow-x-auto scrollbar-thin">
              <TabsTrigger value="general">Общие данные</TabsTrigger>
              <TabsTrigger value="tech">ТУ и 112</TabsTrigger>
              <TabsTrigger value="network">Сеть и связь</TabsTrigger>
              <TabsTrigger value="equipment">Оборудование и медиа</TabsTrigger>
              <TabsTrigger value="maintenance">ТО</TabsTrigger>
              <TabsTrigger value="linked">Процессы</TabsTrigger>
            </TabsList>
          </div>

          <div className="flex-1 overflow-y-auto scrollbar-thin px-5 py-4">
            {/* ── Tab 1: General ── */}
            <TabsContent value="general" className={cn('m-0 space-y-4', !canEditObject && 'pointer-events-none opacity-90')}>
              <Section title="Объект">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="ID объекта">
                    <Input value={draft.object_code ?? ''} placeholder="Например, OBJ-001" onChange={e => setDraft({ ...draft, object_code: e.target.value })} onBlur={e => save({ object_code: e.target.value })} />
                  </Field>
                  <Field label="Ответственный за объект">
                    <Select value={draft.responsible_engineer_id ?? 'none'} onValueChange={v => save({ responsible_engineer_id: v === 'none' ? null : v })}>
                      <SelectTrigger><SelectValue placeholder="Не назначен" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Не назначен</SelectItem>
                        {engineers.map(e => <SelectItem key={e.id} value={String(e.id)}>{e.name}{e.role ? ` · ${e.role === 'installation_team' ? 'монтаж' : 'инженер'}` : ''}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
                <p className="text-xs text-muted-foreground">Назначение относится к объекту и не меняет сотрудников в карточках проектов.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Периодичность ТО">
                    <Input value={draft.maintenance_periodicity ?? ''} placeholder="Например, ежемесячно" onChange={e => setDraft({ ...draft, maintenance_periodicity: e.target.value })} onBlur={e => save({ maintenance_periodicity: e.target.value })} />
                  </Field>
                  <Field label="Следующее ТО">
                    <Input type="date" value={draft.next_maintenance_date ?? ''} onChange={e => save({ next_maintenance_date: e.target.value || null })} />
                    <p className="text-xs text-muted-foreground">
                      {draft.next_maintenance_date
                        ? 'Ручная дата объекта — не изменяется автоматически.'
                        : nearestMonthlyMaintenanceDate
                          ? `По ежемесячной услуге: ${new Date(`${nearestMonthlyMaintenanceDate}T00:00:00`).toLocaleDateString('ru-RU')}`
                          : 'По активной ежемесячной услуге ближайшая дата не запланирована.'}
                    </p>
                  </Field>
                </div>
                <Field label="Адрес">
                  <Input
                    value={draft.address}
                    onChange={e => setDraft({ ...draft, address: e.target.value })}
                    onBlur={e => save({ address: e.target.value })}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Статус объекта">
                    <Select
                      value={draft.status}
                      onValueChange={v => save({ status: v as ObjectPassport['status'] })}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(OBJECT_STATUS_LABELS).map(([k, v]) => (
                          <SelectItem key={k} value={k}>{v}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Проверка данных">
                    <Select value={draft.verification_status} onValueChange={v => save({ verification_status: v as ObjectPassport['verification_status'], ...(v === 'verified' ? { verified_at: new Date().toISOString() } : { verified_at: null, verified_by_employee_id: null }) })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{Object.entries(OBJECT_VERIFICATION_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
                    </Select>
                  </Field>
                  <Field label="ИНН заказчика">
                    <Input
                      value={draft.client_inn ?? ''}
                      onChange={e => setDraft({ ...draft, client_inn: e.target.value })}
                      onBlur={e => save({ client_inn: e.target.value })}
                    />
                  </Field>
                </div>
                <Field label="Заказчик">
                  <Input
                    value={draft.client_name ?? ''}
                    onChange={e => setDraft({ ...draft, client_name: e.target.value })}
                    onBlur={e => save({ client_name: e.target.value })}
                  />
                </Field>
              </Section>

              <Section title="Контакты на объекте">
                {draft.contacts_on_site.length === 0 && (
                  <p className="typo-descriptor">Контакты не добавлены</p>
                )}
                <div className="space-y-2">
                  {draft.contacts_on_site.map(c => (
                    <div key={c.id} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-start">
                      <Input
                        placeholder="ФИО"
                        defaultValue={c.name}
                        onBlur={e => updateContact(c.id, { name: e.target.value })}
                      />
                      <Input
                        placeholder="Должность / роль"
                        defaultValue={c.role ?? ''}
                        onBlur={e => updateContact(c.id, { role: e.target.value })}
                      />
                      <Button
                        variant="ghost" size="icon"
                        onClick={() => removeContact(c.id)}
                        aria-label="Удалить контакт"
                      >
                        <Trash2 size={15} className="text-muted-foreground" />
                      </Button>
                      <Input
                        placeholder="Телефон"
                        defaultValue={c.phone ?? ''}
                        onBlur={e => updateContact(c.id, { phone: e.target.value })}
                      />
                      <Input
                        placeholder="E-mail"
                        defaultValue={c.email ?? ''}
                        onBlur={e => updateContact(c.id, { email: e.target.value })}
                      />
                      <span />
                    </div>
                  ))}
                </div>
                <Button variant="outline" size="sm" onClick={addContact}>
                  <Plus size={14} className="mr-1.5" /> Добавить контакт
                </Button>
              </Section>

              <Section title="Правила доступа">
                <Textarea
                  rows={4}
                  placeholder="Пропуска, часы работы, въезд транспорта…"
                  defaultValue={draft.access_rules ?? ''}
                  onBlur={e => save({ access_rules: e.target.value })}
                />
              </Section>
            </TabsContent>

            {/* ── Tab 2: ТУ и Система-112 ── */}
            <TabsContent value="tech" className={cn('m-0 space-y-4', !canEditObject && 'pointer-events-none opacity-90')}>
              <Section title="Технические условия (ТУ)">
                <Field label="Номер ТУ">
                  <Input
                    defaultValue={draft.tu_number ?? ''}
                    onBlur={e => save({ tu_number: e.target.value })}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Дата выдачи">
                    <Input
                      type="date"
                      defaultValue={draft.tu_issued_date ?? ''}
                      onBlur={e => save({ tu_issued_date: e.target.value || undefined })}
                    />
                  </Field>
                  <Field label="Действуют до">
                    <Input
                      type="date"
                      defaultValue={draft.tu_expiry_date ?? ''}
                      onBlur={e => save({ tu_expiry_date: e.target.value || undefined })}
                    />
                  </Field>
                </div>
                {tuLeft !== undefined && (
                  <div
                    className={cn(
                      'rounded-lg px-3 py-2 typo-text',
                      tuLeft < 0
                        ? 'bg-[hsl(var(--status-error-bg))] text-[hsl(var(--status-error))]'
                        : tuLeft <= TU_WARNING_DAYS
                          ? 'bg-[hsl(var(--status-warning-bg))] text-[hsl(var(--status-warning))]'
                          : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {tuLeft < 0
                      ? `ТУ просрочены на ${Math.abs(tuLeft)} дн.`
                      : `До истечения ТУ осталось ${tuLeft} дн.`}
                  </div>
                )}
              </Section>

              <Section title="Система-112">
                <Field label="Статус ввода в эксплуатацию">
                  <Select
                    value={draft.system_112_status}
                    onValueChange={v => save({ system_112_status: v as ObjectPassport['system_112_status'] })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(SYSTEM_112_LABELS).map(([k, v]) => (
                        <SelectItem key={k} value={k}>{v}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Примечания">
                  <Textarea
                    rows={3}
                    defaultValue={draft.notes ?? ''}
                    onBlur={e => save({ notes: e.target.value })}
                  />
                </Field>
              </Section>
            </TabsContent>

            {/* ── Tab 3: Сеть и связь ── */}
            <TabsContent value="network" className={cn('m-0 space-y-4', !canEditObject && 'pointer-events-none opacity-90')}>
              <Section title="Сетевые параметры">
                <Field label="IP-адреса (через запятую)">
                  <Input
                    defaultValue={draft.network_details.ip_addresses.join(', ')}
                    onBlur={e => save({
                      network_details: {
                        ...draft.network_details,
                        ip_addresses: e.target.value.split(',').map(s => s.trim()).filter(Boolean),
                      },
                    })}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="VLAN">
                    <Input
                      defaultValue={draft.network_details.vlan ?? ''}
                      onBlur={e => save({ network_details: { ...draft.network_details, vlan: e.target.value } })}
                    />
                  </Field>
                  <Field label="Модель роутера">
                    <Input
                      defaultValue={draft.network_details.router_model ?? ''}
                      onBlur={e => save({ network_details: { ...draft.network_details, router_model: e.target.value } })}
                    />
                  </Field>
                </div>
                <Field label="SIM-номера (через запятую)">
                  <Input
                    defaultValue={draft.network_details.sim_numbers.join(', ')}
                    onBlur={e => save({
                      network_details: {
                        ...draft.network_details,
                        sim_numbers: e.target.value.split(',').map(s => s.trim()).filter(Boolean),
                      },
                    })}
                  />
                </Field>
                <Field label="Параметры VPN">
                  <Textarea
                    rows={3}
                    defaultValue={draft.network_details.vpn_params ?? ''}
                    onBlur={e => save({ network_details: { ...draft.network_details, vpn_params: e.target.value } })}
                  />
                </Field>
              </Section>
            </TabsContent>

            {/* ── Tab 4: Оборудование и медиа ── */}
            <TabsContent value="equipment" className={cn('m-0 space-y-4', !canEditObject && 'pointer-events-none opacity-90')}>
              <Section title="Установленное оборудование">
                {draft.equipment_list.length === 0 && (
                  <p className="typo-descriptor">Оборудование не добавлено</p>
                )}
                <div className="space-y-2">
                  {draft.equipment_list.map(e => (
                    <div key={e.id} className="space-y-2 rounded-lg border border-border p-2">
                      {e.source_project_id && (
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline">
                            Из проекта{e.source_project_number ? ` ${e.source_project_number}` : ''}
                          </Badge>
                          {e.quantity ? (
                            <span className="typo-descriptor text-muted-foreground">× {e.quantity}</span>
                          ) : null}
                        </div>
                      )}
                      <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
                        <Input
                          placeholder="Модель"
                          defaultValue={e.model}
                          readOnly={!!e.source_project_id}
                          className={e.source_project_id ? 'bg-muted' : undefined}
                          onBlur={ev => updateEquipment(e.id, { model: ev.target.value })}
                        />
                        <Input
                          placeholder="Серийный номер"
                          defaultValue={e.serial_number ?? ''}
                          onBlur={ev => updateEquipment(e.id, { serial_number: ev.target.value })}
                        />
                        <Button variant="ghost" size="icon" onClick={() => removeEquipment(e.id)} aria-label="Удалить">
                          <Trash2 size={15} className="text-muted-foreground" />
                        </Button>
                        <Field label="Дата установки">
                          <Input
                            type="date"
                            defaultValue={e.install_date ?? ''}
                            onBlur={ev => updateEquipment(e.id, { install_date: ev.target.value })}
                          />
                        </Field>
                        <Field label="Гарантия до">
                          <Input
                            type="date"
                            defaultValue={e.warranty_until ?? ''}
                            onBlur={ev => updateEquipment(e.id, { warranty_until: ev.target.value })}
                          />
                        </Field>
                        <span />
                      </div>
                    </div>
                  ))}

                </div>
                <Button variant="outline" size="sm" onClick={addEquipment}>
                  <Plus size={14} className="mr-1.5" /> Добавить оборудование
                </Button>
              </Section>

              <Section title="Файлы и медиа">
                <div className="flex items-center gap-2">
                  <Select value={uploadCategory} onValueChange={v => setUploadCategory(v as ObjectAttachmentCategory)}>
                    <SelectTrigger className="w-[220px]"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map(c => (
                        <SelectItem key={c} value={c}>{ATTACHMENT_CATEGORY_LABELS[c]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
                    <Upload size={14} className="mr-1.5" /> Загрузить
                  </Button>
                  <input
                    ref={fileInput}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={e => { void handleUpload(e.target.files); e.currentTarget.value = ''; }}
                  />
                </div>

                <div
                  onDragOver={ev => ev.preventDefault()}
                  onDrop={ev => { ev.preventDefault(); void handleUpload(ev.dataTransfer.files); }}
                  className="rounded-lg border border-dashed border-border px-3 py-6 text-center typo-descriptor"
                >
                  Перетащите файлы сюда — они попадут в раздел «{ATTACHMENT_CATEGORY_LABELS[uploadCategory]}»
                </div>

                <div className="space-y-3">
                  {CATEGORIES.map(cat => {
                    const items = draft.attachments.filter(a => a.category === cat);
                    if (items.length === 0) return null;
                    return (
                      <div key={cat} className="space-y-1.5">
                        <p className="typo-descriptor font-medium">{ATTACHMENT_CATEGORY_LABELS[cat]}</p>
                        {items.map(a => (
                          <div key={a.id} className="flex items-center gap-2 rounded-lg bg-muted/50 px-2.5 py-2">
                            <FileText size={14} className="text-muted-foreground shrink-0" />
                            <a
                              href={a.url}
                              target="_blank"
                              rel="noreferrer"
                              className="typo-text truncate hover:text-primary transition-colors flex-1 min-w-0"
                            >
                              {a.name}
                            </a>
                            {a.source_project_id && (
                              <Badge variant="outline" className="shrink-0">из проекта</Badge>
                            )}
                            <Button
                              variant="ghost" size="icon"
                              onClick={() => objectsApi.removeAttachment(draft.id, a.id).then(async () => {
                                const fresh = await objectsApi.fetchById(draft.id);
                                if (fresh) setDraft(fresh);
                              })}
                              aria-label="Удалить файл"
                            >
                              <Trash2 size={14} className="text-muted-foreground" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                  {draft.attachments.length === 0 && (
                    <p className="typo-descriptor">Файлы не загружены</p>
                  )}
                </div>
                {projectAttachments.length > 0 && (
                  <p className="typo-descriptor">
                    {projectAttachments.length} файл(ов) добавлено автоматически из задач проектов
                  </p>
                )}
              </Section>
            </TabsContent>

            <TabsContent value="maintenance" className="m-0 space-y-4">
              <MaintenanceVisitsTab object={draft} monthly={linkedMonthly} engineers={engineers} />
            </TabsContent>

            {/* ── Tab 5: Связанные процессы ── */}
            <TabsContent value="linked" className="m-0 space-y-4">
              <Section title="Лиды по объекту">
                {linkedLeads.length === 0 && <p className="typo-descriptor">Связанных лидов нет</p>}
                {linkedLeads.map(l => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => goToLead(l)}
                    className="w-full text-left rounded-lg bg-muted/50 px-3 py-2.5 hover:bg-accent transition-colors space-y-1"
                  >
                    <div className="flex items-center gap-2">
                      <MapPin size={14} className="text-muted-foreground shrink-0" />
                      <span className="typo-text truncate flex-1 min-w-0">{l.client_name || 'Без названия'}</span>
                      {l.request_number && (
                        <Badge variant="outline" className="shrink-0">{l.request_number}</Badge>
                      )}
                      <ExternalLink size={14} className="text-muted-foreground shrink-0" />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-[22px] typo-descriptor">
                      <span>Статус: {LEAD_STATUS_LABELS[l.status] ?? l.status}</span>
                      {l.channel && <span>· {LEAD_CHANNEL_LABELS[l.channel] ?? l.channel}</span>}
                      {l.assigned_manager_name && <span>· {l.assigned_manager_name}</span>}
                      {l.created_at && <span>· {new Date(l.created_at).toLocaleDateString('ru-RU')}</span>}
                    </div>
                  </button>
                ))}
              </Section>

              <Section title="Проекты">
                {linkedProjects.length === 0 && <p className="typo-descriptor">Связанных проектов нет</p>}
                {linkedProjects.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => goToProject(p)}
                    className="w-full text-left rounded-lg bg-muted/50 px-3 py-2.5 hover:bg-accent transition-colors space-y-1"
                  >
                    <div className="flex items-center gap-2">
                      <Users size={14} className="text-muted-foreground shrink-0" />
                      <span className="typo-text truncate flex-1 min-w-0">{p.title}</span>
                      <Badge variant="outline" className="shrink-0">{p.request_number}</Badge>
                      <ExternalLink size={14} className="text-muted-foreground shrink-0" />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-[22px] typo-descriptor">
                      <span>Этап: {COLUMN_LABELS[p.column] ?? p.column}</span>
                      {p.client_name && <span>· {p.client_name}</span>}
                      {p.deadline && (
                        <span>· Дедлайн {new Date(p.deadline).toLocaleDateString('ru-RU')}</span>
                      )}
                      {p.address && <span>· {p.address}</span>}
                    </div>
                  </button>
                ))}
              </Section>

              <Section title="Ежемесячные услуги">
                {linkedMonthly.length === 0 && <p className="typo-descriptor">Связанных договоров ТО нет</p>}
                {linkedMonthly.map(m => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => goToMonthly(m)}
                    className="w-full text-left rounded-lg bg-muted/50 px-3 py-2.5 hover:bg-accent transition-colors space-y-1"
                  >
                    <div className="flex items-center gap-2">
                      <Repeat size={14} className="text-muted-foreground shrink-0" />
                      <span className="typo-text truncate flex-1 min-w-0">{m.title}</span>
                      <Badge variant="outline" className="shrink-0">{m.request_number}</Badge>
                      <ExternalLink size={14} className="text-muted-foreground shrink-0" />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-[22px] typo-descriptor">
                      <span>Этап: {monthlyStageLabel(m.status)}</span>
                      <span>· Оплата: {MONTHLY_PAYMENT_LABELS[m.payment_status] ?? m.payment_status}</span>
                      {m.monthly_amount > 0 && (
                        <span>· {m.monthly_amount.toLocaleString('ru-RU')} ₽/мес</span>
                      )}
                      {m.contract_end_date && (
                        <span>· до {new Date(m.contract_end_date).toLocaleDateString('ru-RU')}</span>
                      )}
                    </div>
                  </button>
                ))}
              </Section>

              <Section title="История объекта">
                {timeline.length === 0 && <p className="typo-descriptor">Событий пока нет</p>}
                <div className="space-y-0">
                  {timeline.map((t, i) => (
                    <div key={t.id} className="flex gap-3">
                      <div className="flex flex-col items-center shrink-0 pt-1.5">
                        <span className={cn('w-2 h-2 rounded-full', TIMELINE_TONE[t.kind])} />
                        {i < timeline.length - 1 && <span className="flex-1 w-px bg-border my-1" />}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (t.project) goToProject(t.project);
                          else if (t.monthly) goToMonthly(t.monthly);
                          else if (t.lead) goToLead(t.lead);
                        }}
                        className="flex-1 min-w-0 text-left rounded-lg px-2 py-1.5 mb-1.5 transition-colors hover:bg-accent cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="shrink-0">{TIMELINE_LABEL[t.kind]}</Badge>
                          <span className="typo-text truncate flex-1 min-w-0">{t.title}</span>
                          <span className="typo-descriptor shrink-0">
                            {t.date ? new Date(t.date).toLocaleDateString('ru-RU') : '—'}
                          </span>
                        </div>
                        {t.subtitle && <p className="typo-descriptor mt-0.5 truncate">{t.subtitle}</p>}
                      </button>
                    </div>
                  ))}
                </div>
              </Section>

              <Section title="Адрес">
                <div className="flex items-center gap-2 typo-text">
                  <MapPin size={14} className="text-muted-foreground" />
                  <span className="truncate">{draft.address}</span>
                </div>
              </Section>

              <Section title="Комментарии">
                <EntityComments entityType="object_passport" entityId={draft.id} />
              </Section>

            </TabsContent>
          </div>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
