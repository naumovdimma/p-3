import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Trash2, Check, X } from 'lucide-react';
import { monthlyApi, monthlyFilesApi } from '@/services/monthly-projects';
import type { MonthlyAddress, MonthlyCPState, MonthlyProject } from '@/types/monthly-project';
import type { Project, QuestionnaireData, ProjectSite, SalesStage } from '@/types/project';
import { QuestionnairePanel } from '@/components/project/QuestionnairePanel';
import { MonthlyCPModal } from '@/components/monthly/MonthlyCPModal';
import { withNewCPVersion } from '@/components/monthly/MonthlyProjectSheet';
import { BillingDaySelect } from '@/components/monthly/BillingDaySelect';
import { MONTHLY_BILLING_PERIOD_LABELS, type MonthlyBillingPeriod } from '@/types/monthly-project';
import { ObjectSearchSelect } from '@/components/objects/ObjectSearchSelect';
import { objectsApi } from '@/services/object-passports';


import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export interface MonthlyWizardPrefill {
  title?: string;
  clientName?: string;
  inn?: string;
  bik?: string;
  account?: string;
  email?: string;
  phone?: string;
  addresses?: MonthlyAddress[];
  /** Проект CRM, из которого запущено КП на ТО (постгарантийные продажи) */
  sourceProjectId?: string;
  sourceProjectTitle?: string;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated?: (project: MonthlyProject) => void;
  /** Предзаполнение шага 1 (например, из завершённого проекта) */
  prefill?: MonthlyWizardPrefill;
}




const STEPS = [
  { id: 1, label: 'Объект и договор' },
  { id: 2, label: 'Анкета' },
  { id: 3, label: 'КП' },
];

function defaultSales(): SalesStage {
  return {
    leads_source: 'phone',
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
    payment_type: 'none',
    has_advance: false,
    advance_payment_confirmed: false,
    required_next_stage_docs: [],
    contract_generated: false,
    direct_offer_sent: false, direct_tz_agreed: false, direct_signed: false,
    portal_tz_agreed: false, portal_ks_done: false, portal_offers_signed: false, portal_agreed: false, portal_signed: false,
    auction_tz_agreed: false, auction_registration_done: false, auction_special_account: false,
    auction_bid_submitted: false, auction_bidding_done: false, auction_agreed: false,
    auction_contract_secured: false, auction_signed: false,
  };
}

function buildDraft(
  form: FormState,
  qData: QuestionnaireData | undefined,
  sites: ProjectSite[] | undefined,
  salesPatch: Partial<SalesStage>,
): Project {
  const validAddresses = form.addresses.filter((a) => a.address.trim().length > 0);
  // Reconcile saved sites with current step 1 addresses: keep filled-in data
  // for addresses that still exist, add newly created ones, drop removed ones.
  const derivedSites: ProjectSite[] = validAddresses.map((a) => {
    const siteId = `site-${a.id}`;
    const existing = sites?.find((s) => s.id === siteId);
    if (existing) {
      return {
        ...existing,
        address: a.address,
        object_type: a.object_type || existing.object_type,
      };
    }
    return {
      id: siteId,
      object_id: a.object_id,
      address: a.address,
      systems: [],
      object_type: a.object_type || undefined,
    };
  });

  const sales: SalesStage = {
    ...defaultSales(),
    questionnaire_data: qData,
    questionnaire_filled: !!qData,
    ...salesPatch,
  };

  return {
    id: `draft_monthly`,
    request_number: 'ТО-DRAFT',
    title: form.title || 'ТО и каналы',
    client_name: form.clientName,
    client_phone: form.phone,
    client_email: form.email,
    client_inn: form.inn,
    client_bik: form.bik,
    client_account: form.account,
    lead_channel: 'phone',
    address: validAddresses[0]?.address ?? '',
    sites: derivedSites,
    priority: 'medium',
    column: 'sales_quiz',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    assignees: {},
    sales,
    supply: { equipment_list: [], supplier_requests: [], supplier_invoices_uploaded: false, equipment_ready: false, logistics_assignee_id: '' },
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
      accounting_closing_docs: false, invoices_and_acts: false, is_monthly_service: true,
    },
    maintenance: {
      maintenance_engineer_id: '', monthly_billing_active: false, logs: [],
      status: 'active', contract_type: 'paid', monitoring_connection: 'online',
      last_service_date: '', next_service_date: '',
      monthly_fee: form.amount || 0, communication_fee: 0, communication_payer: 'client',
      payment_history: [], service_requests: [],
    },
    notes: form.notes,
  };
}

interface FormState {
  title: string;
  clientName: string;
  inn: string;
  bik: string;
  account: string;
  email: string;
  phone: string;
  addresses: MonthlyAddress[];
  services: { apu: boolean; rspi: boolean; fire: boolean; channels: boolean };
  noChannels: boolean;
  channelOnly: boolean;
  start: string;
  end: string;
  billingDay: number;
  billingPeriod: MonthlyBillingPeriod;
  amount: number;
  paymentDeadlineDays: number;
  notes: string;
}

const initialForm = (): FormState => ({
  title: '',
  clientName: '',
  inn: '',
  bik: '',
  account: '',
  email: '',
  phone: '',
  addresses: [],
  services: { apu: false, rspi: false, fire: false, channels: true },
  noChannels: false,
  channelOnly: false,
  start: '',
  end: '',
  billingDay: 30,
  billingPeriod: 'month',
  amount: 0,
  paymentDeadlineDays: 10,
  notes: '',
});

export function MonthlyProjectWizard({ open, onOpenChange, onCreated, prefill }: Props) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<FormState>(initialForm);
  const [qData, setQData] = useState<QuestionnaireData | undefined>(undefined);
  const [sites, setSites] = useState<ProjectSite[] | undefined>(undefined);
  const [salesPatch, setSalesPatch] = useState<Partial<SalesStage>>({});
  const [cpFinalized, setCpFinalized] = useState(false);
  const [cpState, setCpState] = useState<MonthlyCPState | undefined>(undefined);
  const cpBlobsRef = useRef<Array<{ blob: Blob; fileName: string }>>([]);


  useEffect(() => {
    if (open) {
      setStep(1);
      setForm({
        ...initialForm(),
        ...(prefill
          ? {
              title: prefill.title ?? '',
              clientName: prefill.clientName ?? '',
              inn: prefill.inn ?? '',
              bik: prefill.bik ?? '',
              account: prefill.account ?? '',
              email: prefill.email ?? '',
              phone: prefill.phone ?? '',
              addresses: prefill.addresses ?? [],
            }
          : {}),
      });
      setQData(undefined);
      setSites(undefined);
      setSalesPatch({});
      setCpFinalized(false);
      cpBlobsRef.current = [];
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);


  const validAddresses = form.addresses.filter((a) => a.address.trim().length > 0);
  const step1Valid =
    form.title.trim().length > 0 &&
    form.clientName.trim().length > 0 &&
    validAddresses.length > 0 &&
    !!form.start && !!form.end;

  const draftProject = useMemo(
    () => buildDraft(form, qData, sites, salesPatch),
    [form, qData, sites, salesPatch],
  );

  const finalize = async (cp?: MonthlyCPState) => {
    let created: MonthlyProject;
    try {
      created = await monthlyApi.create({
        title: form.title.trim(),
        client_name: form.clientName.trim(),
        client_inn: form.inn || qData?.inn || undefined,
        client_bik: form.bik || undefined,
        client_account: form.account || undefined,
        client_email: form.email || qData?.contact_email || undefined,
        client_phone: form.phone || qData?.contact_phone || undefined,
        addresses: validAddresses,
        object_id: validAddresses[0]?.object_id,
        services: form.services,
        is_channel_only: form.channelOnly,
        no_channels_provided: form.noChannels,
        contract_start_date: form.start,
        contract_end_date: form.end,
        billing_day: form.billingDay,
        billing_period: form.billingPeriod,
        monthly_amount: Number(cp?.monthly_total ?? form.amount) || 0,
        payment_deadline_days: form.paymentDeadlineDays,
        notes: form.notes || undefined,
        questionnaire_data: qData,
        sites,
        cp: withNewCPVersion(
          undefined,
          cp ?? { generated_at: new Date().toISOString() },
          cpBlobsRef.current.map((b) => b.fileName),
          {
            source_project_id: prefill?.sourceProjectId,
            source_project_title: prefill?.sourceProjectTitle,
          },
        ),

      });
    } catch (e) {
      console.warn('Failed to create monthly project', e);
      toast.error('Не удалось создать проект');
      return;
    }

    // Attach generated CP PDFs to the freshly created monthly project (real upload to backend).
    // Multi-address projects produce one PDF per address (+ optional "Общее").
    if (cpBlobsRef.current.length > 0) {
      try {
        for (const { blob, fileName } of cpBlobsRef.current) {
          const file = new File([blob], fileName, { type: 'application/pdf' });
          await monthlyFilesApi.upload(created.id, null, 'cp', file);
        }
      } catch (e) {
        console.warn('Failed to attach CP to monthly project', e);
        toast.error('КП сформировано, но не удалось прикрепить файл(ы) к карточке');
      }
    }


    // Объекты, попавшие в договор ТО, переводим в статус «На обслуживании»
    for (const a of validAddresses) {
      if (!a.object_id) continue;
      try { await objectsApi.update(a.object_id, { status: 'active_service' }); } catch { /* noop */ }
    }

    toast.success('КП на ежемесячные услуги сформировано');
    onCreated?.(created);
    onOpenChange(false);
  };

  // Step 3: CP opens as its own dialog on top; hide wizard dialog during that step.
  const wizardOpen = open && step !== 3;
  const cpOpen = open && step === 3 && !cpFinalized;

  return (
    <>
      <Dialog open={wizardOpen} onOpenChange={(v) => { if (!v && step !== 3) onOpenChange(false); }}>
        <DialogContent className="max-w-[960px] w-[95vw] max-h-[92vh] h-[92vh] p-0 gap-0 overflow-hidden !flex flex-col">
          {/* Header + stepper */}
          <div className="px-5 pt-5 pb-4 border-b border-border shrink-0">
            <div className="flex items-center justify-between mb-3">
              <h2 className="typo-h3">Новое КП на ежемесячные услуги</h2>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onOpenChange(false)}>
                <X size={16} />
              </Button>
            </div>
            <div className="flex items-center gap-1">
              {STEPS.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    if (s.id < step) setStep(s.id);
                    else if (s.id === 2 && step1Valid) setStep(2);
                  }}
                  className={cn(
                    'flex items-center gap-1.5 px-2 py-1.5 rounded-full text-xs font-medium flex-1 justify-center transition-colors',
                    step === s.id
                      ? 'bg-primary text-primary-foreground'
                      : step > s.id
                        ? 'bg-emerald-500/15 text-emerald-700'
                        : 'bg-muted text-muted-foreground',
                  )}
                >
                  {step > s.id ? <Check size={12} /> : <span>{s.id}.</span>}
                  <span>{s.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-hidden min-h-0">
            {step === 1 && (
              <div className="h-full overflow-y-auto scrollbar-thin p-5">
                <Step1Form form={form} setForm={setForm} />
              </div>
            )}
            {step === 2 && (
              <div className="h-full overflow-y-auto scrollbar-thin px-5 py-4">
                <QuestionnairePanel
                  key={form.addresses.map((a) => `${a.id}:${a.address}`).join('|')}
                  open
                  embedded
                  variant="monthly"
                  onClose={() => setStep(1)}
                  onSubmit={(qd, ss) => {
                    setQData(qd);
                    setSites(ss);
                    setStep(3);
                  }}
                  initialData={qData}
                  project={draftProject}
                />

              </div>
            )}
          </div>

          {/* Footer (only step 1 needs its own; step 2 uses the questionnaire's footer) */}
          {step === 1 && (
            <div className="border-t border-border px-5 py-3 flex items-center justify-between shrink-0">
              <Button variant="outline" onClick={() => onOpenChange(false)}>Отмена</Button>
              <div className="text-xs text-muted-foreground">Шаг 1 из 3</div>
              <Button disabled={!step1Valid} onClick={() => setStep(2)}>Далее: анкета</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Step 3: CP constructor overlay (собственный конструктор для ТО) */}
      {cpOpen && (
        <MonthlyCPModal
          open
          onOpenChange={(v) => {
            if (!v && !cpFinalized) setStep(2);
          }}
          onBack={() => setStep(2)}
          requestNumber="ТО-DRAFT"
          title={form.title || 'ТО и каналы'}
          client={{ name: form.clientName, inn: form.inn, phone: form.phone, email: form.email }}
          addresses={form.addresses}
          questionnaire={qData}
          sites={sites}
          monthlyAmount={form.amount}
          initialState={cpState}
          submitLabel="Сформировать КП"
          onSubmit={async (state, pdfs) => {
            cpBlobsRef.current = pdfs;
            setCpState(state);
            setCpFinalized(true);
            await finalize(state);
          }}
        />
      )}

    </>
  );
}

// ─────────────────────────────────────────────────────────
// Step 1 form
// ─────────────────────────────────────────────────────────
function Step1Form({ form, setForm }: { form: FormState; setForm: (u: (p: FormState) => FormState) => void }) {
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((p) => ({ ...p, [key]: value }));

  return (
    <div className="space-y-5 text-[14px]">
      <section className="space-y-3">
        <h3 className="text-[16px] font-semibold">Объект и заказчик</h3>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Label>Название</Label>
            <Input value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="ТО и каналы: ООО Ромашка" />
          </div>
          <div>
            <Label>Заказчик</Label>
            <Input value={form.clientName} onChange={(e) => set('clientName', e.target.value)} />
          </div>
          <div>
            <Label>ИНН</Label>
            <Input value={form.inn} onChange={(e) => set('inn', e.target.value)} />
          </div>
          <div>
            <Label>Email</Label>
            <Input value={form.email} onChange={(e) => set('email', e.target.value)} />
          </div>
          <div>
            <Label>Телефон</Label>
            <Input value={form.phone} onChange={(e) => set('phone', e.target.value)} />
          </div>
          <div>
            <Label>БИК</Label>
            <Input value={form.bik} onChange={(e) => set('bik', e.target.value)} />
          </div>
          <div>
            <Label>Расчётный счёт</Label>
            <Input value={form.account} onChange={(e) => set('account', e.target.value)} />
          </div>
        </div>
      </section>

      <section className="space-y-2">
        <h3 className="text-[16px] font-semibold">Объекты обслуживания *</h3>
        <p className="text-xs text-muted-foreground">
          Адреса выбираются только из реестра «Объекты». Можно указать несколько объектов, покрытых договором.
        </p>
        <ObjectSearchSelect
          value={form.addresses.map((a) => a.object_id!).filter(Boolean)}
          onChange={(ids) =>
            set(
              'addresses',
              ids.map((id) => {
                const existing = form.addresses.find((a) => a.object_id === id);
                const obj = objectsApi.get(id);
                return existing
                  ? { ...existing, address: obj?.address ?? existing.address }
                  : { id: `addr_${id}`, object_id: id, address: obj?.address ?? '' };
              }),
            )
          }
        />
      </section>

      <section className="space-y-2">
        <h3 className="text-[16px] font-semibold">Каналы связи</h3>
        <label className="flex items-center gap-2 cursor-pointer">
          <Checkbox checked={form.noChannels} onCheckedChange={(v) => set('noChannels', !!v)} />
          <span>Каналы не предоставляем</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <Checkbox checked={form.channelOnly} onCheckedChange={(v) => set('channelOnly', !!v)} />
          <span>Только каналы (без выезда инженера)</span>
        </label>
      </section>


      <section className="space-y-2">
        <h3 className="text-[16px] font-semibold">Сроки и оплата</h3>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Дата начала</Label>
            <Input type="date" value={form.start} onChange={(e) => set('start', e.target.value)} />
          </div>
          <div>
            <Label>Дата окончания</Label>
            <Input type="date" value={form.end} onChange={(e) => set('end', e.target.value)} />
          </div>
          <div>
            <Label>Число закрытия (день месяца)</Label>
            <BillingDaySelect value={form.billingDay} onChange={(v) => set('billingDay', v)} className="w-full" />
          </div>




          <div>
            <Label>Дедлайн оплаты, дней</Label>
            <Input
              type="number"
              min={1}
              value={form.paymentDeadlineDays}
              onChange={(e) => set('paymentDeadlineDays', Number(e.target.value) || 10)}
            />
          </div>
        </div>
      </section>

      <section>
        <Label>Заметки</Label>
        <Textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} rows={2} />
      </section>
    </div>
  );
}
