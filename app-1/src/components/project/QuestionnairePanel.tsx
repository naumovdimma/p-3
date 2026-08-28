import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ChevronLeft, ChevronRight, Check, X, Upload, Plus, Trash2, MapPin } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { QuestionnaireData, QuestionnaireSiteData, ObjectStatus, SurveyStage, RspiState, ProjectWorkType, ProjectSite, ProjectSiteSystemKey, QuestionnaireContact, MaintenanceWorkBlock } from '@/types/project';
import type { Project } from '@/types/project';
import { objectsApi } from '@/services/object-passports';
import { resolveBackendAssetUrl } from '@/services/asset-url';

interface QuestionnairePanelProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: QuestionnaireData, sites: ProjectSite[]) => void;
  initialData?: QuestionnaireData;
  project?: Project;
  /** When true, renders inline (no absolute positioning) — for use inside a parent modal. */
  embedded?: boolean;
  /** 'monthly' — сокращённая анкета для договора на ТО и каналы */
  variant?: 'default' | 'monthly';
}

const STEPS = [
  { id: 1, label: 'Контакты' },
  { id: 2, label: 'Объект' },
  { id: 3, label: 'Тех. данные' },
  { id: 4, label: 'Тип проекта' },
  { id: 5, label: 'Агент' },
];

const MONTHLY_STEPS = [
  { id: 1, label: 'Контакты' },
  { id: 2, label: 'Объект' },
];

const TO_APU_EQUIPMENT = ['БУУ-02', 'БУУ-3', 'БАО-60', 'БАО-300', 'Клон'];
const TO_APU_WORKS = ['Основной канал', 'Резервный канал', 'Протирка', 'Проверка конфигов', 'Прохождение сигнала'];
const TO_RSPI_EQUIPMENT = ['РСПИ исп.2', 'РСПИ исп.2Т', 'БСМС-VT'];
const TO_RSPI_WORKS = ['Пожарка', 'Тандем', 'КТСО'];

const SYSTEM_OPTIONS: { key: ProjectSiteSystemKey; label: string }[] = [
  { key: 'fire', label: 'АПС' },
  { key: 'soue', label: 'СОУЭ' },
  { key: 'video', label: 'Видеонаблюдение' },
  { key: 'access', label: 'СКУД' },
  { key: 'alarm', label: 'ОС' },
];

const OBJECT_TYPE_OPTIONS = [
  { value: 'residential', label: 'Жилой' },
  { value: 'commercial', label: 'Коммерческий' },
  { value: 'industrial', label: 'Промышленный' },
  { value: 'social', label: 'Социальный' },
  { value: 'other', label: 'Другое' },
];


const PROJECT_TYPE_LABELS: Record<ProjectWorkType, string> = {
  montazh_bao: 'Монтаж БАО',
  montazh_ktso: 'Монтаж КТСО (БСМС-VT)',
  montazh_rspi: 'Монтаж РСПИ',
  montazh_tandem: 'Монтаж Тандем',
  montazh_oso: 'Монтаж ОСО',
  montazh_soue: 'Монтаж СОУЭ',
  montazh_sps: 'Монтаж СПС',
  proekt_rso: 'Проект РСО',
  proekt_rspi: 'Проект РСПИ',
  proekt_sps: 'Проект СПС',
  proekt_soue: 'Проект СОУЭ',
  proekt_oso: 'Проект ОСО',
  dodelka_bao: 'Доделка (канал и сдача) БАО',
  dodelka_ktso: 'Доделка КТСО (БСМС-VT)',
  dodelka_rspi: 'Доделка (канал и сдача) РСПИ',
  dodelka_tandem: 'Доделка (канал и сдача) Тандем',
  dodelka_soue: 'Доделка СОУЭ',
  dodelka_oso: 'Доделка ОСО',
  dodelka_sps: 'Доделка СПС',
  to_bao: 'Техническое обслуживание БАО',
  to_ktso: 'Техническое обслуживание КТСО (БСМС-VT)',
  to_rspi: 'Техническое обслуживание РСПИ',
  kanal_1_bao: 'Предоставление 1 канала связи БАО',
  kanal_2_bao: 'Предоставление 2х каналов связи БАО',
  kanal_tandem: 'Предоставление канала связи Тандем',
  montazh_bao_kanal_3: 'Монтаж БАО + канал 3 мес (стройка)',
  otdelnaya_postavka: 'Отдельная поставка оборудования',
  other: 'Иной проект',
};

const PROJECT_TYPE_GROUPS: { label: string; types: ProjectWorkType[] }[] = [
  { label: 'Монтаж', types: ['montazh_bao', 'montazh_ktso', 'montazh_rspi', 'montazh_tandem', 'montazh_oso', 'montazh_soue', 'montazh_sps'] },
  { label: 'Проектирование', types: ['proekt_rso', 'proekt_rspi', 'proekt_sps', 'proekt_soue', 'proekt_oso'] },
  { label: 'Доделка', types: ['dodelka_bao', 'dodelka_ktso', 'dodelka_rspi', 'dodelka_tandem', 'dodelka_soue', 'dodelka_oso', 'dodelka_sps'] },
  { label: 'Техобслуживание', types: ['to_bao', 'to_ktso', 'to_rspi'] },
  { label: 'Каналы связи', types: ['kanal_1_bao', 'kanal_2_bao', 'kanal_tandem'] },
  { label: 'Прочее', types: ['montazh_bao_kanal_3', 'otdelnaya_postavka', 'other'] },
];

function makeSiteId() {
  return `site-${Math.random().toString(36).slice(2, 9)}`;
}

function buildInitialSites(project?: Project): ProjectSite[] {
  if (project?.sites && project.sites.length > 0) {
    return project.sites.map(s => ({ ...s }));
  }
  return [{
    id: makeSiteId(),
    address: project?.address || '',
    systems: [],
    object_type: undefined,
  }];
}

function buildInitialSiteData(sites: ProjectSite[], initialData?: QuestionnaireData): QuestionnaireSiteData[] {
  return sites.map((site, idx) => {
    const existing = initialData?.sites_data?.find(sd => sd.site_id === site.id);
    if (existing) return existing;
    return {
      site_id: site.id,
      object_name: idx === 0 ? (initialData?.object_name || '') : '',
      object_status: idx === 0 ? (initialData?.object_status || 'active') : 'active',
      bti_plan_uploaded: idx === 0 ? (initialData?.bti_plan_uploaded || false) : false,
    };
  });
}

function getDefaultData(project?: Project): QuestionnaireData {
  return {
    full_name: project?.client_name || '',
    inn: project?.client_inn || '',
    contact_email: project?.client_email || '',
    contact_phone: project?.client_phone || '',
    contact_messengers: '',
    object_name: project?.title || '',
    object_address: project?.address || '',
    object_status: 'active',
    bti_plan_uploaded: false,
    sites_data: [],
    needs_survey: false,
    survey_stage: undefined,
    has_tu_tt: false,
    has_project_rso_ospi: false,
    has_fire_safety_project: false,
    has_voice_alert_system: false,
    has_fire_alarm_sps: false,
    has_rspi_one_channel: false,
    rspi_state: undefined,
    project_types: [],
    lead_source_info: '',
    manager_assigned: project?.assignees.head_manager?.name || '',
    client_reward: '',
  };
}

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="typo-text font-medium">{label}</Label>
      {children}
    </div>
  );
}

export function QuestionnairePanel({ open, onClose, onSubmit, initialData, project, embedded = false, variant = 'default' }: QuestionnairePanelProps) {
  const isMonthly = variant === 'monthly';

  const [step, setStep] = useState(1);
  const [data, setData] = useState<QuestionnaireData>(() => initialData ?? getDefaultData(project));
  const [sites, setSites] = useState<ProjectSite[]>(() => buildInitialSites(project));
  const [sitesData, setSitesData] = useState<QuestionnaireSiteData[]>(() =>
    buildInitialSiteData(buildInitialSites(project), initialData),
  );
  const [btiFiles, setBtiFiles] = useState<Record<string, { name: string; url?: string } | null>>({});
  const [btiLoading, setBtiLoading] = useState<Record<string, boolean>>({});
  const [btiError, setBtiError] = useState<Record<string, string | undefined>>({});

  useEffect(() => {
    if (open) {
      const nextSites = buildInitialSites(project);
      setData(initialData ?? getDefaultData(project));
      setSites(nextSites);
      setSitesData(buildInitialSiteData(nextSites, initialData));
      setBtiFiles({});
      setBtiError({});
      setStep(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open || isMonthly) return;
    let cancelled = false;
    const loadBtiFiles = async () => {
      const results = await Promise.all(sites.map(async (site) => {
        if (!site.object_id) return [site.id, null] as const;
        const object = await objectsApi.fetchById(site.object_id);
        const file = object?.attachments.find((attachment) => attachment.category === 'bti_plans');
        return [site.id, file ? { name: file.name, url: resolveBackendAssetUrl(file.url) } : null] as const;
      }));
      if (cancelled) return;
      const filesBySite = Object.fromEntries(results);
      setBtiFiles(filesBySite);
      setSitesData((current) => current.map((siteData) => ({
        ...siteData,
        bti_plan_uploaded: Boolean(filesBySite[siteData.site_id]),
      })));
    };
    void loadBtiFiles();
    return () => { cancelled = true; };
  }, [open, isMonthly, sites]);

  const uploadBtiPlan = async (site: ProjectSite, file?: File) => {
    if (!file) return;
    if (!site.object_id) {
      setBtiError((current) => ({ ...current, [site.id]: 'Сначала свяжите адрес с паспортом объекта.' }));
      return;
    }
    setBtiLoading((current) => ({ ...current, [site.id]: true }));
    setBtiError((current) => ({ ...current, [site.id]: undefined }));
    try {
      const attachment = await objectsApi.uploadAttachment(site.object_id, file, 'bti_plans');
      if (!attachment) throw new Error('Файл не удалось сохранить');
      setBtiFiles((current) => ({
        ...current,
        [site.id]: { name: attachment.name, url: resolveBackendAssetUrl(attachment.url) },
      }));
      setSitesData((current) => current.map((siteData) => siteData.site_id === site.id
        ? { ...siteData, bti_plan_uploaded: true }
        : siteData));
    } catch (error) {
      setBtiError((current) => ({
        ...current,
        [site.id]: error instanceof Error ? error.message : 'Не удалось загрузить план БТИ',
      }));
    } finally {
      setBtiLoading((current) => ({ ...current, [site.id]: false }));
    }
  };

  if (!open) return null;

  const update = <K extends keyof QuestionnaireData>(key: K, value: QuestionnaireData[K]) => {
    setData(prev => ({ ...prev, [key]: value }));
  };

  const toggleProjectType = (t: ProjectWorkType) => {
    setData(prev => ({
      ...prev,
      project_types: prev.project_types.includes(t)
        ? prev.project_types.filter(x => x !== t)
        : [...prev.project_types, t],
    }));
  };

  // Sites helpers
  const updateSite = (id: string, patch: Partial<ProjectSite>) => {
    setSites(prev => prev.map(s => s.id === id ? { ...s, ...patch } : s));
  };
  const toggleSystem = (id: string, key: ProjectSiteSystemKey) => {
    setSites(prev => prev.map(s => {
      if (s.id !== id) return s;
      const has = s.systems.includes(key);
      return { ...s, systems: has ? s.systems.filter(k => k !== key) : [...s.systems, key] };
    }));
  };
  const updateSiteData = (id: string, patch: Partial<QuestionnaireSiteData>) => {
    setSitesData(prev => prev.map(sd => sd.site_id === id ? { ...sd, ...patch } : sd));
  };
  const addSite = () => {
    const id = makeSiteId();
    setSites(prev => [...prev, { id, address: '', systems: [], object_type: undefined }]);
    setSitesData(prev => [...prev, { site_id: id, object_name: '', object_status: 'active', bti_plan_uploaded: false }]);
  };
  const removeSite = (id: string) => {
    if (sites.length <= 1) return;
    setSites(prev => prev.filter(s => s.id !== id));
    setSitesData(prev => prev.filter(sd => sd.site_id !== id));
  };

  // Contacts helpers (monthly variant)
  const contacts: QuestionnaireContact[] = data.contacts ?? [];
  const addContact = () => {
    update('contacts', [
      ...contacts,
      { id: `c_${Math.random().toString(36).slice(2, 8)}`, full_name: '', position: '', phone: '', email: '', comment: '' },
    ]);
  };
  const updateContact = (id: string, patch: Partial<QuestionnaireContact>) => {
    update('contacts', contacts.map(c => (c.id === id ? { ...c, ...patch } : c)));
  };
  const removeContact = (id: string) => update('contacts', contacts.filter(c => c.id !== id));

  // ТО blocks helpers
  const updateToBlock = (
    siteId: string,
    key: 'to_apu' | 'to_rspi',
    patch: Partial<MaintenanceWorkBlock>,
  ) => {
    setSitesData(prev => prev.map(sd => {
      if (sd.site_id !== siteId) return sd;
      const current: MaintenanceWorkBlock = sd[key] ?? { works: [] };
      return { ...sd, [key]: { ...current, ...patch } };
    }));
  };
  const toggleToWork = (siteId: string, key: 'to_apu' | 'to_rspi', work: string) => {
    setSitesData(prev => prev.map(sd => {
      if (sd.site_id !== siteId) return sd;
      const current: MaintenanceWorkBlock = sd[key] ?? { works: [] };
      const has = current.works.includes(work);
      return {
        ...sd,
        [key]: { ...current, works: has ? current.works.filter(w => w !== work) : [...current.works, work] },
      };
    }));
  };

  const canFinish = data.full_name.trim().length > 0;


  const handleFinish = () => {
    if (!canFinish) return;
    const first = sites[0];
    const firstData = sitesData.find(sd => sd.site_id === first?.id);
    const merged: QuestionnaireData = {
      ...data,
      sites_data: sitesData,
      // Backward compatibility mirrors
      object_name: firstData?.object_name || data.object_name,
      object_address: first?.address || data.object_address,
      object_status: firstData?.object_status || data.object_status,
      bti_plan_uploaded: firstData?.bti_plan_uploaded ?? data.bti_plan_uploaded,
    };
    onSubmit(merged, sites);
    if (!embedded) onClose();
  };

  const steps = isMonthly ? MONTHLY_STEPS : STEPS;
  const totalSteps = steps.length;


  return (
    <div
      className={cn(
        'flex flex-col bg-background',
        embedded
          ? 'h-full w-full'
          : 'absolute right-full top-0 bottom-0 z-10 border-r border-border shadow-lg',
      )}
      style={embedded ? undefined : { width: '440px' }}
      data-questionnaire-panel
    >
      {/* Header */}
      <div className={cn('px-5 pt-4 pb-4 border-b border-border shrink-0', embedded && 'pt-0 border-b-0 pb-3')}>
        {!embedded && (
          <div className="flex items-center justify-between mb-4">
            <h3 className="typo-h3">Анкета-опросник</h3>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose}>
              <X size={16} />
            </Button>
          </div>
        )}

        {/* Stepper */}
        <div className="flex items-center gap-1">
          {steps.map((s, i) => (
            <div key={s.id} className="flex items-center flex-1">
              <button
                onClick={() => setStep(s.id)}
                className={cn(
                  'flex items-center gap-1 px-1.5 py-1 rounded-full text-xs font-medium transition-colors w-full justify-center',
                  step === s.id
                    ? 'bg-primary text-primary-foreground'
                    : step > s.id
                      ? 'bg-status-success-bg text-status-success'
                      : 'bg-muted text-muted-foreground',
                )}
              >
                {step > s.id ? <Check size={10} /> : <span>{s.id}</span>}
                <span className="truncate text-[10px]">{s.label}</span>
              </button>
              {i < steps.length - 1 && (
                <div className={cn('w-2 h-px mx-0.5 shrink-0', step > s.id ? 'bg-status-success' : 'bg-border')} />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-5 py-5">
        {step === 1 && (
          <div className="space-y-4">
            <h4 className="typo-section-label">Контактные данные</h4>
            <FieldRow label="ФИО">
              <Input placeholder="Иванов Иван Иванович" value={data.full_name} onChange={e => update('full_name', e.target.value)} />
            </FieldRow>
            <FieldRow label="ИНН">
              <Input placeholder="7701234567" value={data.inn} onChange={e => update('inn', e.target.value)} />
            </FieldRow>
            <FieldRow label="Электронная почта">
              <Input placeholder="email@example.com" value={data.contact_email} onChange={e => update('contact_email', e.target.value)} />
            </FieldRow>
            <FieldRow label="Телефон">
              <Input placeholder="+7 XXX XXX XX XX" value={data.contact_phone} onChange={e => update('contact_phone', e.target.value)} />
            </FieldRow>
            <FieldRow label="Мессенджеры (WA, TG, и т.д.)">
              <Input placeholder="@telegram, +7..." value={data.contact_messengers} onChange={e => update('contact_messengers', e.target.value)} />
            </FieldRow>

            {isMonthly && (
              <div className="border-t border-border pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="typo-section-label">Дополнительные контакты</h4>
                  <span className="typo-descriptor">{contacts.length}</span>
                </div>

                {contacts.map((c, idx) => (
                  <div key={c.id} className="rounded-lg border border-border p-3 space-y-2.5 bg-card">
                    <div className="flex items-center justify-between">
                      <span className="typo-descriptor font-medium text-foreground">Контакт #{idx + 1}</span>
                      <button
                        onClick={() => removeContact(c.id)}
                        className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                        title="Удалить контакт"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <FieldRow label="ФИО">
                      <Input value={c.full_name} onChange={e => updateContact(c.id, { full_name: e.target.value })} placeholder="Петров Пётр" />
                    </FieldRow>
                    <FieldRow label="Должность">
                      <Input value={c.position || ''} onChange={e => updateContact(c.id, { position: e.target.value })} placeholder="Главный инженер" />
                    </FieldRow>
                    <div className="grid grid-cols-2 gap-2">
                      <FieldRow label="Телефон">
                        <Input value={c.phone || ''} onChange={e => updateContact(c.id, { phone: e.target.value })} placeholder="+7 XXX XXX XX XX" />
                      </FieldRow>
                      <FieldRow label="Почта">
                        <Input value={c.email || ''} onChange={e => updateContact(c.id, { email: e.target.value })} placeholder="email@example.com" />
                      </FieldRow>
                    </div>
                    <FieldRow label="Комментарий">
                      <Textarea
                        value={c.comment || ''}
                        onChange={e => updateContact(c.id, { comment: e.target.value })}
                        className="min-h-[56px] resize-none"
                      />
                    </FieldRow>
                  </div>
                ))}

                <Button variant="outline" size="sm" className="gap-1.5 w-full" onClick={addContact}>
                  <Plus size={14} /> Добавить контакт
                </Button>
              </div>
            )}
          </div>
        )}


        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="typo-section-label">Адреса объекта</h4>
              <span className="typo-descriptor">{sites.length}</span>
            </div>

            {sites.map((site, idx) => {
              const sd = sitesData.find(x => x.site_id === site.id);
              return (
                <div key={site.id} className="rounded-lg border border-border p-3 space-y-3 bg-card">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <MapPin size={13} className="text-muted-foreground" />
                      <span className="typo-descriptor font-medium text-foreground">Адрес #{idx + 1}</span>
                    </div>
                    {sites.length > 1 && (
                      <button
                        onClick={() => removeSite(site.id)}
                        className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                        title="Удалить адрес"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>

                  <FieldRow label="Наименование объекта">
                    <Input
                      placeholder="ЖК Солнечный, корпус А"
                      value={sd?.object_name || ''}
                      onChange={e => updateSiteData(site.id, { object_name: e.target.value })}
                    />
                  </FieldRow>

                  <FieldRow label="Адрес">
                    <Input
                      placeholder="г. Москва, ул. Ленина, 42"
                      value={site.address}
                      onChange={e => updateSite(site.id, { address: e.target.value })}
                    />
                  </FieldRow>

                  {!isMonthly && (
                    <FieldRow label="Тип объекта">
                      <Select
                        value={site.object_type || ''}
                        onValueChange={v => updateSite(site.id, { object_type: v })}
                      >
                        <SelectTrigger className="w-full"><SelectValue placeholder="Выберите" /></SelectTrigger>
                        <SelectContent>
                          {OBJECT_TYPE_OPTIONS.map(o => (
                            <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FieldRow>
                  )}

                  <FieldRow label="Статус объекта">
                    <Select
                      value={sd?.object_status || 'active'}
                      onValueChange={v => updateSiteData(site.id, { object_status: v as ObjectStatus })}
                    >
                      <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="construction">Стройка</SelectItem>
                        <SelectItem value="active">Действующий объект</SelectItem>
                      </SelectContent>
                    </Select>
                  </FieldRow>

                  {isMonthly ? (
                    <div className="space-y-3">
                      <ToWorkBlock
                        title="ТО АПУ"
                        description="Работы по аппаратуре передачи уведомлений"
                        equipmentOptions={TO_APU_EQUIPMENT}
                        works={TO_APU_WORKS}
                        value={sd?.to_apu}
                        onEquipmentChange={v => updateToBlock(site.id, 'to_apu', { equipment: v })}
                        onToggleWork={w => toggleToWork(site.id, 'to_apu', w)}
                      />
                      <ToWorkBlock
                        title="ТО РСПИ"
                        description="Работы по радиосистеме передачи извещений"
                        equipmentOptions={TO_RSPI_EQUIPMENT}
                        works={TO_RSPI_WORKS}
                        value={sd?.to_rspi}
                        onEquipmentChange={v => updateToBlock(site.id, 'to_rspi', { equipment: v })}
                        onToggleWork={w => toggleToWork(site.id, 'to_rspi', w)}
                      />
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        <Label className="typo-text font-medium">Системы на объекте</Label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {SYSTEM_OPTIONS.map(opt => (
                            <label key={opt.key} className="flex items-center gap-2 py-1 cursor-pointer">
                              <Checkbox
                                checked={site.systems.includes(opt.key)}
                                onCheckedChange={() => toggleSystem(site.id, opt.key)}
                              />
                              <span className="typo-text text-sm">{opt.label}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2 rounded-md border border-border p-3">
                        <div className="flex items-center justify-between gap-3">
                          <Label className="typo-text">План БТИ</Label>
                          <span className={cn(
                            'rounded-full px-2 py-1 text-xs font-medium',
                            btiFiles[site.id] ? 'bg-emerald-100 text-emerald-800' : 'bg-muted text-muted-foreground',
                          )}>
                            {btiFiles[site.id] ? 'Загружен' : 'Не загружен'}
                          </span>
                        </div>
                        {btiFiles[site.id] ? (
                          <div className="flex items-center justify-between gap-2 text-sm">
                            <span className="truncate text-muted-foreground">{btiFiles[site.id]?.name}</span>
                            {btiFiles[site.id]?.url && (
                              <a
                                className="shrink-0 text-primary underline"
                                href={btiFiles[site.id]?.url}
                                target="_blank"
                                rel="noreferrer"
                              >
                                Открыть
                              </a>
                            )}
                          </div>
                        ) : sd?.bti_plan_uploaded ? (
                          <p className="text-xs text-amber-700">
                            В старой анкете план был отмечен, но файл в паспорте объекта не найден.
                          </p>
                        ) : null}
                        <input
                          id={`bti-plan-${site.id}`}
                          type="file"
                          className="sr-only"
                          accept=".pdf,.dwg,image/*"
                          disabled={!site.object_id || btiLoading[site.id]}
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            event.currentTarget.value = '';
                            void uploadBtiPlan(site, file);
                          }}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="w-full gap-1.5"
                          disabled={!site.object_id || btiLoading[site.id]}
                          onClick={() => document.getElementById(`bti-plan-${site.id}`)?.click()}
                        >
                          <Upload size={14} />
                          {btiLoading[site.id] ? 'Загрузка…' : btiFiles[site.id] ? 'Заменить план БТИ' : 'Загрузить план БТИ'}
                        </Button>
                        {!site.object_id && (
                          <p className="text-xs text-muted-foreground">Сначала свяжите адрес с паспортом объекта.</p>
                        )}
                        {btiError[site.id] && <p className="text-xs text-destructive">{btiError[site.id]}</p>}
                      </div>
                    </>
                  )}

                </div>
              );
            })}

            <Button variant="outline" size="sm" className="gap-1.5 w-full" onClick={addSite}>
              <Plus size={14} /> Добавить адрес
            </Button>

            <div className="border-t border-border pt-4 mt-2">
              <h4 className="typo-section-label mb-3">Обследование</h4>
              <div className="flex items-center justify-between py-2">
                <Label className="typo-text">Нужно ли обследование?</Label>
                <Switch checked={data.needs_survey} onCheckedChange={v => update('needs_survey', v)} />
              </div>
              {data.needs_survey && (
                <FieldRow label="На каком этапе?">
                  <Select value={data.survey_stage || ''} onValueChange={v => update('survey_stage', v as SurveyStage)}>
                    <SelectTrigger className="w-full"><SelectValue placeholder="Выберите" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="before_cp">До КП</SelectItem>
                      <SelectItem value="after_cp">После КП</SelectItem>
                    </SelectContent>
                  </Select>
                </FieldRow>
              )}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h4 className="typo-section-label">Технические данные (Да / Нет)</h4>

            <div className="space-y-3">
              <div className="flex items-center justify-between py-1.5">
                <Label className="typo-text cursor-pointer">Наличие ТУ, ТТ</Label>
                <Switch checked={data.has_tu_tt} onCheckedChange={v => update('has_tu_tt', v)} />
              </div>
              <div className="flex items-center justify-between py-1.5">
                <Label className="typo-text cursor-pointer">Наличие проекта РСО, ОСПИ</Label>
                <Switch checked={data.has_project_rso_ospi} onCheckedChange={v => update('has_project_rso_ospi', v)} />
              </div>
              <div className="flex items-center justify-between py-1.5">
                <Label className="typo-text cursor-pointer">Проект по пожарной безопасности</Label>
                <Switch checked={data.has_fire_safety_project} onCheckedChange={v => update('has_fire_safety_project', v)} />
              </div>
              <div className="flex items-center justify-between py-1.5">
                <Label className="typo-text cursor-pointer">Система оповещения (ОСО / СОУЭ)</Label>
                <Switch checked={data.has_voice_alert_system} onCheckedChange={v => update('has_voice_alert_system', v)} />
              </div>
              <div className="flex items-center justify-between py-1.5">
                <Label className="typo-text cursor-pointer">СПС для подключения РСПИ</Label>
                <Switch checked={data.has_fire_alarm_sps} onCheckedChange={v => update('has_fire_alarm_sps', v)} />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between py-1.5">
                  <Label className="typo-text cursor-pointer">РСПИ с одним каналом</Label>
                  <Switch checked={data.has_rspi_one_channel} onCheckedChange={v => update('has_rspi_one_channel', v)} />
                </div>
                {data.has_rspi_one_channel && (
                  <div className="ml-4 pl-3 border-l-2 border-border">
                    <FieldRow label="Состояние РСПИ">
                      <Select value={data.rspi_state || ''} onValueChange={v => update('rspi_state', v as RspiState)}>
                        <SelectTrigger className="w-full"><SelectValue placeholder="Выберите" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="submitted">Сдан</SelectItem>
                          <SelectItem value="not_submitted">Не сдан</SelectItem>
                        </SelectContent>
                      </Select>
                    </FieldRow>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h4 className="typo-section-label">Тип проекта</h4>
            <p className="typo-descriptor">Выберите один или несколько типов работ</p>

            <div className="space-y-5">
              {PROJECT_TYPE_GROUPS.map(group => (
                <div key={group.label}>
                  <p className="typo-descriptor font-semibold text-foreground mb-2">{group.label}</p>
                  <div className="space-y-1.5">
                    {group.types.map(t => (
                      <div key={t} className="flex items-center gap-2">
                        <Checkbox
                          checked={data.project_types.includes(t)}
                          onCheckedChange={() => toggleProjectType(t)}
                          id={`pt-${t}`}
                        />
                        <label htmlFor={`pt-${t}`} className="typo-text cursor-pointer text-sm">{PROJECT_TYPE_LABELS[t]}</label>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <h4 className="typo-section-label">Данные агента</h4>
            <FieldRow label="Откуда пришёл лид">
              <Textarea placeholder="Источник лида..." value={data.lead_source_info} onChange={e => update('lead_source_info', e.target.value)} className="min-h-[60px] resize-none" />
            </FieldRow>
            <FieldRow label="Назначение менеджера">
              <Input placeholder="ФИО менеджера" value={data.manager_assigned} onChange={e => update('manager_assigned', e.target.value)} />
            </FieldRow>
            <FieldRow label="Вознаграждение заказчику (если нужно)">
              <Input placeholder="Сумма или описание" value={data.client_reward} onChange={e => update('client_reward', e.target.value)} />
            </FieldRow>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-5 py-4 border-t border-border shrink-0 flex items-center justify-between">
        <Button variant="outline" size="sm" onClick={() => step > 1 ? setStep(step - 1) : onClose()} className="gap-1">
          <ChevronLeft size={14} /> {step > 1 ? 'Назад' : 'Отмена'}
        </Button>

        {step < totalSteps ? (
          <Button size="sm" onClick={() => setStep(step + 1)} className="gap-1">
            Далее <ChevronRight size={14} />
          </Button>
        ) : (
          <Button size="sm" onClick={handleFinish} disabled={!canFinish} className="gap-1">
            <Check size={14} /> {isMonthly ? 'Создать КП' : 'Завершить'}
          </Button>
        )}
      </div>
    </div>

  );
}

interface ToWorkBlockProps {
  title: string;
  description: string;
  equipmentOptions: string[];
  works: string[];
  value?: MaintenanceWorkBlock;
  onEquipmentChange: (v: string) => void;
  onToggleWork: (w: string) => void;
}

function ToWorkBlock({
  title,
  description,
  equipmentOptions,
  works,
  value,
  onEquipmentChange,
  onToggleWork,
}: ToWorkBlockProps) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2.5">
      <div>
        <h5 className="typo-text font-medium text-foreground">{title}</h5>
        <p className="typo-descriptor text-muted-foreground">{description}</p>
      </div>

      <FieldRow label="Оборудование">
        <Select value={value?.equipment || ''} onValueChange={onEquipmentChange}>
          <SelectTrigger className="w-full"><SelectValue placeholder="Выберите оборудование" /></SelectTrigger>
          <SelectContent>
            {equipmentOptions.map(o => (
              <SelectItem key={o} value={o}>{o}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FieldRow>

      <div className="space-y-1.5">
        <Label className="typo-text font-medium">Работы</Label>
        <div className="grid grid-cols-2 gap-1.5">
          {works.map(w => (
            <label key={w} className="flex items-center gap-2 py-1 cursor-pointer">
              <Checkbox
                checked={(value?.works ?? []).includes(w)}
                onCheckedChange={() => onToggleWork(w)}
              />
              <span className="typo-text text-sm">{w}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

