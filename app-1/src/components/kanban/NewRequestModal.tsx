import { useState, useMemo, useEffect, useRef } from 'react';
import { Plus, Trash2, Building2, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import type { Project, Employee, LeadSource, LeadChannel, ProjectPriority, ProjectSite, ProjectSiteSystemKey } from '@/types/project';
import { searchContacts, type ContactSuggestion } from '@/services/contacts-data';
import { createLead } from '@/services/leads-data';
import { ObjectSearchSelect } from '@/components/objects/ObjectSearchSelect';
import { objectsApi } from '@/services/object-passports';
import { SYSTEM_CATALOG } from '@/lib/system-catalog';

// ── Label maps ──

const sourceLabels: Record<LeadSource, string> = {
  email: 'Входящее письмо',
  phone: 'Входящий звонок',
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  website_form: 'Форма на сайте',
  agent: 'Агент / Рекомендация',
  auction: 'Аукцион',
};

const priorityLabels: Record<ProjectPriority, string> = {
  low: 'Низкий',
  medium: 'Средний',
  high: 'Высокий',
  critical: 'Критический',
};

const systemOptions: { key: ProjectSiteSystemKey; label: string }[] =
  SYSTEM_CATALOG.map(entry => ({ key: entry.key, label: entry.short }));

interface SiteDraft {
  id: string;
  /** Ссылка на паспорт объекта — обязательна */
  object_id: string;
  address: string;
  systems: ProjectSiteSystemKey[];
}

interface FormData {
  title: string;
  selectedLeadId?: string;
  sites: SiteDraft[];
  source: LeadSource;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  contactInn: string;
  contactBik: string;
  contactAccount: string;
  priority: ProjectPriority;
  assigneeId: string;
}

const emptyForm = (): FormData => ({
  title: '',
  selectedLeadId: undefined,
  sites: [],
  source: 'phone',
  contactName: '',
  contactPhone: '',
  contactEmail: '',
  contactInn: '',
  contactBik: '',
  contactAccount: '',
  priority: 'medium',
  assigneeId: '',
});

interface NewRequestModalProps {
  employees: Employee[];
  projects: Project[];
  /** Persists the project and resolves with the saved record (real id). */
  onCreated: (project: Project) => Promise<Project>;
}

export function NewRequestModal({ employees, projects, onCreated }: NewRequestModalProps) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormData>(emptyForm);
  const [contactSuggestions, setContactSuggestions] = useState<ContactSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [contactSelected, setContactSelected] = useState(false);
  /** Контакт не найден в базе — лид создаётся вместе с проектом. */
  const [pendingLead, setPendingLead] = useState(false);
  const [saving, setSaving] = useState(false);
  // Синхронная защита от второго клика до перерисовки кнопки.
  const creatingRef = useRef(false);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  const managers = useMemo(() => employees.filter(e => e.role === 'head_manager' || e.role === 'object_manager'), [employees]);

  // Contact name search with debounce
  useEffect(() => {
    if (contactSelected || form.contactName.length < 2) {
      setContactSuggestions([]);
      return;
    }
    setShowSuggestions(true);
    const timer = setTimeout(async () => {
      const results = await searchContacts(form.contactName);
      setContactSuggestions(results);
    }, 300);
    return () => clearTimeout(timer);
  }, [form.contactName, contactSelected]);

  const selectContact = (contact: ContactSuggestion) => {
    setForm(prev => ({
      ...prev,
      selectedLeadId: contact.source === 'lead' ? contact.id : undefined,
      contactName: contact.name,
      contactPhone: contact.phone || prev.contactPhone,
      contactEmail: contact.email || prev.contactEmail,
      contactInn: contact.inn || prev.contactInn,
      contactBik: contact.bik || prev.contactBik,
      contactAccount: contact.account || prev.contactAccount,
    }));
    setContactSelected(true);
    setPendingLead(false);
    setShowSuggestions(false);
  };

  const duplicateWarning = useMemo(() => {
    const phone = form.contactPhone.replace(/\D/g, '');
    const addresses = form.sites.map(s => s.address.toLowerCase().trim()).filter(Boolean);
    if (!addresses.length && !phone) return null;
    return projects.find(p => {
      if (addresses.some(a => a.length > 3 && p.address.toLowerCase().includes(a))) return true;
      if (phone && phone.length >= 7 && p.client_phone?.replace(/\D/g, '').includes(phone)) return true;
      return false;
    });
  }, [form.sites, form.contactPhone, projects]);

  const update = <K extends keyof FormData>(key: K, value: FormData[K]) => {
    setForm(prev => ({
      ...prev,
      [key]: value,
      ...(key === 'contactName' ? { selectedLeadId: undefined } : {}),
    }));
    if (key === 'contactName') {
      setContactSelected(false);
      setPendingLead(false);
    }
  };

  const createLeadFromContact = () => {
    const name = form.contactName.trim();
    if (!name) return;
    setForm(prev => ({ ...prev, contactName: name, selectedLeadId: undefined }));
    setPendingLead(true);
    setContactSelected(true);
    setShowSuggestions(false);
  };

  const toggleSystem = (siteId: string, key: ProjectSiteSystemKey) => {
    setForm(prev => ({
      ...prev,
      sites: prev.sites.map(s =>
        s.id === siteId
          ? {
              ...s,
              systems: s.systems.includes(key)
                ? s.systems.filter(k => k !== key)
                : [...s.systems, key],
            }
          : s
      ),
    }));
  };

  /** Синхронизация выбранных паспортов объекта с подпроектами */
  const setObjectIds = (ids: string[]) => {
    setForm(prev => ({
      ...prev,
      sites: ids.map(id => {
        const existing = prev.sites.find(s => s.object_id === id);
        const obj = objectsApi.get(id);
        return existing
          ? { ...existing, address: obj?.address ?? existing.address }
          : { id: `site_${id}`, object_id: id, address: obj?.address ?? '', systems: [] as ProjectSiteSystemKey[] };
      }),
    }));
  };

  const sitesValid = form.sites.every(s => s.object_id && s.systems.length > 0);
  const isValid = form.title.trim() && form.contactName.trim() && form.sites.length > 0 && sitesValid;

  const handleCreate = async () => {
    if (!isValid || saving || creatingRef.current) return;
    creatingRef.current = true;
    setSaving(true);

    const assignee = managers.find(m => m.id === form.assigneeId) || managers[0];

    const sites: ProjectSite[] = form.sites.map(s => ({
      id: s.id,
      object_id: s.object_id,
      address: s.address.trim(),
      systems: s.systems,
    }));

    const primaryAddress = sites[0].address;

    // Контактное лицо не найдено в базе — создаём лид вместе с проектом,
    // чтобы в карточке осталась ссылка, а не только текст.
    let leadId = form.selectedLeadId;
    if (pendingLead) {
      const createdLead = await createLead({
        client_name: form.contactName.trim(),
        client_phone: form.contactPhone.trim() || undefined,
        client_email: form.contactEmail.trim() || undefined,
        client_inn: form.contactInn.trim() || undefined,
        client_bik: form.contactBik.trim() || undefined,
        client_account: form.contactAccount.trim() || undefined,
        channel: form.source as LeadChannel,
        status: 'new',
        object_id: sites[0].object_id,
      });
      leadId = createdLead.id;
      // Если проект не сохранится, повторная попытка использует уже
      // созданный лид, а не создаст второй.
      setForm(prev => ({ ...prev, selectedLeadId: createdLead.id }));
      setPendingLead(false);
    }

    const newProject: Project = {
      // Временный идентификатор нужен только типу Project; на сервер он не
      // отправляется, а после сохранения карточка получает реальный id.
      id: '',
      lead_id: leadId,
      request_number: `ЗВ-${String(Date.now()).slice(-7)}`,
      title: form.title.trim(),
      client_name: form.contactName.trim(),
      client_phone: form.contactPhone.trim(),
      client_email: form.contactEmail.trim() || undefined,
      client_inn: form.contactInn.trim() || undefined,
      client_bik: form.contactBik.trim() || undefined,
      client_account: form.contactAccount.trim() || undefined,
      lead_channel: form.source as LeadChannel,
      address: primaryAddress,
      sites,
      object_id: sites[0].object_id,
      priority: form.priority,
      column: 'incoming',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      assignees: { head_manager: assignee },
      sales: {
        leads_source: form.source,
        questionnaire_filled: false,
        cp_status: 'none',
        cp_generated: false,
        contract_status: 'none',
        contract_file_uploaded: false,
        legal_checked: false,
        advance_paid: false,
        installer_requested: false,
        installer_crew_document_ready: false,
        installer_crew_document_sent: false,
        payment_type: 'none' as const,
        has_advance: false,
        advance_payment_confirmed: false,
        required_next_stage_docs: [],
        contract_generated: false,
        direct_offer_sent: false, direct_tz_agreed: false, direct_signed: false,
        portal_tz_agreed: false, portal_ks_done: false, portal_offers_signed: false, portal_agreed: false, portal_signed: false,
        auction_tz_agreed: false, auction_registration_done: false, auction_special_account: false,
        auction_bid_submitted: false, auction_bidding_done: false, auction_agreed: false,
        auction_contract_secured: false, auction_signed: false,
      },
      supply: {
        equipment_list: [],
        supplier_requests: [],
        supplier_invoices_uploaded: false,
        equipment_ready: false,
        logistics_assignee_id: '',
      },
      implementation: {
        equipment_reserved: false, isp_status: 'inactive', sim_activated: false,
        installation_photos: [], bti_drawing_uploaded: false, video_fixation_link: '',
        installation_date: '', installation_assignee_id: '', delivery_assignee_id: '',
        ip_address: '', installation_act_uploaded: false,
        site_confirmed: false, channel_type: 'internet', sim_number: '',
        supervisor_status: 'pending', supervisor_remarks: '',
        is_construction: false, our_project: true, bti_plan_file: false, mounting_complete: false, project_docs_ready: false,
        rso_application: false, rso_tu_copy: false, rso_mounting_acts: false, rso_equipment_passports: false,
        rso_maintenance_contract: false, rso_channel_contract: false, rso_bti_plans: false,
        rso_equipment_location: false, rso_project_docs: false, rso_status: 'none',
        channel_activation_file: false, channel_activation_email_sent: false,
        rspi_application: false, rspi_mounting_acts: false, rspi_contractor_license: false,
        rspi_maintenance_contract: false, rspi_maintenance_license: false, rspi_fire_alarm_contract: false,
        rspi_fire_alarm_license: false, rspi_bti_plans: false, rspi_equipment_location: false,
        rspi_project_docs: false, rspi_channel_contract: false, rspi_status: 'none',
        maintenance_prep_contract: false,
      },
      handover: {
        application_number: '', submission_112_status: 'not_submitted', submission_112_date: '',
        submission_112_step: 'submitted', signal_act_uploaded: false,
        doc_monitoring_contract: false, doc_monitoring_contract_original: false,
        doc_maintenance_contract: false, doc_maintenance_contract_original: false,
        doc_pnr_acts: false, doc_pnr_acts_original: false, documents_storage_location: '',
        signal_confirmed: false, client_present: false, handover_media: [],
        closing_documents_signed: false, final_act_generated: false,
        final_payment_received: false, communication_first_payment: 0,
        acceptance_act: false, executive_drawing: false, closing_accounting_docs: false,
        cover_letter: false, ai_drawing_generated: false,
        accounting_closing_docs: false, invoices_and_acts: false, is_monthly_service: false,
      },
      maintenance: {
        maintenance_engineer_id: '', monthly_billing_active: false, logs: [],
        status: 'active', contract_type: 'paid', monitoring_connection: 'online',
        last_service_date: '', next_service_date: '',
        monthly_fee: 0, communication_fee: 0, communication_payer: 'client',
        payment_history: [], service_requests: [],
      },
      production: {
        uploaded_docs: {}, uploaded_application_docs: {},
        external_tasks: [], welcome_letter_sent: false, registered_in_1c: false,
        materials_reserved: false, invoice_forms_filled: false,
        application_docs_ready: false, tu_tt_application_filled: false,
      },
      applications: {
        channel_org_file: false, channel_org_email_sent: false, channel_org_approved: false,
        channel_disconnect_file: false, channel_disconnect_email_sent: false, channel_disconnect_approved: false,
        tu_application_file: false, tu_proxy_checked: false, tu_ownership_file: false, tu_status: 'none',
        tt_application_file: false, tt_proxy_checked: false, tt_ownership_file: false, tt_status: 'none',
      },
      notes: '',
    };

    try {
      await onCreated(newProject);
      setForm(emptyForm());
      setPendingLead(false);
      setOpen(false);
      toast.success(pendingLead ? 'Проект создан, лид добавлен' : 'Проект создан');
    } catch (error) {
      console.error('[NewRequestModal] Project create failed', error);
      toast.error('Проект не создан', {
        description: 'Проверьте соединение и повторите попытку. Если ошибка повторится — сообщите администратору.',
      });
    } finally {
      creatingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setForm(emptyForm()); }}>
      <DialogTrigger asChild>
        <Button size="sm" className="h-9 gap-1.5">
          <Plus size={16} />
          Новый проект
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="typo-h2">Новый проект</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Title */}
          <div className="space-y-1.5">
            <Label className="typo-text font-medium">Название проекта <span className="text-destructive">*</span></Label>
            <Input
              placeholder="например, ООО Вектор — сеть складов"
              value={form.title}
              onChange={e => update('title', e.target.value)}
            />
          </div>

          {/* Objects (subprojects) */}
          <div className="space-y-2">
            <Label className="typo-text font-medium">
              Объекты обслуживания <span className="text-destructive">*</span>
            </Label>
            <p className="text-xs text-muted-foreground">
              Адреса выбираются только из реестра «Объекты». Каждый объект — отдельный подпроект;
              КП и договор общие на проект.
            </p>
            <ObjectSearchSelect
              value={form.sites.map(s => s.object_id)}
              onChange={setObjectIds}
            />
            <div className="space-y-3">
              {form.sites.map((site, idx) => (
                <div key={site.id} className="rounded-md border border-border p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium flex items-center gap-1.5 min-w-0">
                      <Building2 size={14} className="text-muted-foreground shrink-0" />
                      <span className="truncate">{site.address || `Объект ${idx + 1}`}</span>
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground hover:text-destructive shrink-0"
                      onClick={() => setObjectIds(form.sites.filter(s => s.id !== site.id).map(s => s.object_id))}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {systemOptions.map(opt => (
                      <Badge
                        key={opt.key}
                        variant={site.systems.includes(opt.key) ? 'default' : 'outline'}
                        className="cursor-pointer select-none px-3 py-1.5 text-sm"
                        onClick={() => toggleSystem(site.id, opt.key)}
                      >
                        {opt.label}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Duplicate warning */}
          {duplicateWarning && (
            <div className="rounded-md border border-status-warning bg-[hsl(var(--status-warning-bg))] p-3">
              <p className="text-sm font-medium text-[hsl(var(--status-warning))]">
                ⚠️ По этому адресу/телефону уже ведётся проект «{duplicateWarning.title}»
              </p>
            </div>
          )}

          {/* Source */}
          <div className="space-y-1.5">
            <Label className="typo-text font-medium">Источник</Label>
            <Select value={form.source} onValueChange={v => update('source', v as LeadSource)}>
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.entries(sourceLabels) as [LeadSource, string][]).map(([k, v]) => (
                  <SelectItem key={k} value={k}>{v}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Contact */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5 relative col-span-2">
              <Label className="typo-text font-medium">Контактное лицо <span className="text-destructive">*</span></Label>
              <Input
                placeholder="Начните вводить ФИО..."
                value={form.contactName}
                onChange={e => update('contactName', e.target.value)}
                onFocus={() => { if (contactSuggestions.length > 0) setShowSuggestions(true); }}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                autoComplete="off"
              />
              {showSuggestions && !contactSelected && form.contactName.length >= 2 && (
                <div
                  ref={suggestionsRef}
                  className="absolute top-full left-0 right-0 z-50 mt-1 bg-popover border border-border rounded-lg shadow-lg max-h-48 overflow-auto"
                >
                  {contactSuggestions.length > 0 ? (
                    contactSuggestions.map(c => (
                      <button
                        key={`${c.source}-${c.id}`}
                        type="button"
                        className="w-full text-left px-3 py-2 hover:bg-accent transition-colors text-sm"
                        onMouseDown={e => e.preventDefault()}
                        onClick={() => selectContact(c)}
                      >
                        <div className="font-medium">{c.name}</div>
                        <div className="text-xs text-muted-foreground flex gap-2">
                          {c.phone && <span>{c.phone}</span>}
                          {c.email && <span>{c.email}</span>}
                          {c.inn && <span>ИНН: {c.inn}</span>}
                        </div>
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-2 text-sm text-muted-foreground">
                      Контакт не найден в базе
                    </div>
                  )}
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 border-t border-border px-3 py-2 text-left text-sm text-primary transition-colors hover:bg-accent"
                    onMouseDown={e => e.preventDefault()}
                    onClick={createLeadFromContact}
                  >
                    <Plus size={14} className="shrink-0" />
                    <span className="truncate">Создать лид: «{form.contactName.trim()}»</span>
                  </button>
                </div>
              )}
              {pendingLead && (
                <p className="text-xs text-muted-foreground flex items-start gap-1.5">
                  <Info size={12} className="mt-0.5 shrink-0" />
                  Новый лид будет создан вместе с проектом.
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="typo-text font-medium">Телефон</Label>
              <Input
                placeholder="+7 999 123 45 67"
                value={form.contactPhone}
                onChange={e => update('contactPhone', e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="typo-text font-medium">Email</Label>
              <Input
                placeholder="email@example.com"
                value={form.contactEmail}
                onChange={e => update('contactEmail', e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="typo-text font-medium">ИНН</Label>
              <Input
                placeholder="1234567890"
                value={form.contactInn}
                onChange={e => update('contactInn', e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="typo-text font-medium">БИК</Label>
              <Input
                placeholder="044525225"
                value={form.contactBik}
                onChange={e => update('contactBik', e.target.value.replace(/\D/g, '').slice(0, 9))}
                maxLength={9}
                inputMode="numeric"
              />
            </div>
            <div className="space-y-1.5 col-span-2">
              <Label className="typo-text font-medium">Расчётный счёт</Label>
              <Input
                placeholder="40702810000000000000"
                value={form.contactAccount}
                onChange={e => update('contactAccount', e.target.value.replace(/\D/g, '').slice(0, 20))}
                maxLength={20}
                inputMode="numeric"
              />
            </div>
          </div>

          {/* Priority & Assignee */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="typo-text font-medium">Приоритет</Label>
              <Select value={form.priority} onValueChange={v => update('priority', v as ProjectPriority)}>
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.entries(priorityLabels) as [ProjectPriority, string][]).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="typo-text font-medium">Ответственный</Label>
              <Select value={form.assigneeId} onValueChange={v => update('assigneeId', v)}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Авто" />
                </SelectTrigger>
                <SelectContent>
                  {managers.map(m => (
                    <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Отмена</Button>
          </DialogClose>
          <Button onClick={handleCreate} disabled={!isValid || saving}>
            {saving ? 'Сохранение…' : 'Создать'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
