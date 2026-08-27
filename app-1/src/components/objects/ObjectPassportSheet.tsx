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
  daysUntil, TU_WARNING_DAYS,
} from '@/types/object-passport';
import { objectsApi } from '@/services/object-passports';
import { projectsApi } from '@/services/api';
import { monthlyApi, subscribeMonthly } from '@/services/monthly-projects';
import type { Project } from '@/types/project';
import type { MonthlyProject } from '@/types/monthly-project';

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

export function ObjectPassportSheet({ object, open, onOpenChange, onOpenProject }: Props) {
  const [draft, setDraft] = useState<ObjectPassport | null>(object);
  const [projects, setProjects] = useState<Project[]>([]);
  const [monthly, setMonthly] = useState<MonthlyProject[]>(monthlyApi.list());
  const [uploadCategory, setUploadCategory] = useState<ObjectAttachmentCategory>('bti_plans');
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => { setDraft(object); }, [object]);

  useEffect(() => {
    if (!open) return;
    projectsApi.getAll().then(setProjects).catch(() => {});
    void monthlyApi.refresh();
    const unsub = subscribeMonthly(() => setMonthly(monthlyApi.list()));
    return unsub;
  }, [open]);

  const linkedProjects = useMemo(
    () => projects.filter(p =>
      (p.object_id && String(p.object_id) === draft?.id) ||
      (p.sites ?? []).some(st => st.object_id && String(st.object_id) === draft?.id)),
    [projects, draft?.id],
  );
  const linkedMonthly = useMemo(
    () => monthly.filter(m =>
      (m.object_id && String(m.object_id) === draft?.id) ||
      (m.addresses ?? []).some(a => a.object_id && String(a.object_id) === draft?.id) ||
      (m.sites ?? []).some(st => st.object_id && String(st.object_id) === draft?.id)),
    [monthly, draft?.id],
  );

  /** Файлы из связанных проектов, попадающие в паспорт автоматически */
  const projectAttachments = useMemo(
    () => draft?.attachments.filter(a => a.source_project_id) ?? [],
    [draft?.attachments],
  );

  if (!draft) return null;

  const save = async (patch: Partial<ObjectPassport>) => {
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
          </div>
        </div>

        <Tabs defaultValue="general" className="flex-1 flex flex-col min-h-0">
          <div className="px-5 pt-3 shrink-0">
            <TabsList className="w-full justify-start overflow-x-auto scrollbar-thin">
              <TabsTrigger value="general">Общие данные</TabsTrigger>
              <TabsTrigger value="tech">ТУ и 112</TabsTrigger>
              <TabsTrigger value="network">Сеть и связь</TabsTrigger>
              <TabsTrigger value="equipment">Оборудование и медиа</TabsTrigger>
              <TabsTrigger value="linked">Процессы</TabsTrigger>
            </TabsList>
          </div>

          <div className="flex-1 overflow-y-auto scrollbar-thin px-5 py-4">
            {/* ── Tab 1: General ── */}
            <TabsContent value="general" className="m-0 space-y-4">
              <Section title="Объект">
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
            <TabsContent value="tech" className="m-0 space-y-4">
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
            <TabsContent value="network" className="m-0 space-y-4">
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
            <TabsContent value="equipment" className="m-0 space-y-4">
              <Section title="Установленное оборудование">
                {draft.equipment_list.length === 0 && (
                  <p className="typo-descriptor">Оборудование не добавлено</p>
                )}
                <div className="space-y-2">
                  {draft.equipment_list.map(e => (
                    <div key={e.id} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                      <Input
                        placeholder="Модель"
                        defaultValue={e.model}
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

            {/* ── Tab 5: Связанные процессы ── */}
            <TabsContent value="linked" className="m-0 space-y-4">
              <Section title="Проекты">
                {linkedProjects.length === 0 && <p className="typo-descriptor">Связанных проектов нет</p>}
                {linkedProjects.map(p => (
                  <button
                    key={p.id}
                    onClick={() => onOpenProject?.(p)}
                    className="w-full flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2.5 text-left hover:bg-accent transition-colors"
                  >
                    <Users size={14} className="text-muted-foreground shrink-0" />
                    <span className="typo-text truncate flex-1 min-w-0">{p.title}</span>
                    <Badge variant="outline" className="shrink-0">{p.request_number}</Badge>
                    <ExternalLink size={14} className="text-muted-foreground shrink-0" />
                  </button>
                ))}
              </Section>

              <Section title="Ежемесячные услуги">
                {linkedMonthly.length === 0 && <p className="typo-descriptor">Связанных договоров ТО нет</p>}
                {linkedMonthly.map(m => (
                  <div key={m.id} className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2.5">
                    <Repeat size={14} className="text-muted-foreground shrink-0" />
                    <span className="typo-text truncate flex-1 min-w-0">{m.title}</span>
                    <Badge variant="outline" className="shrink-0">{m.request_number}</Badge>
                  </div>
                ))}
              </Section>

              <Section title="Адрес">
                <div className="flex items-center gap-2 typo-text">
                  <MapPin size={14} className="text-muted-foreground" />
                  <span className="truncate">{draft.address}</span>
                </div>
              </Section>
            </TabsContent>
          </div>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
