import { useState, useEffect } from 'react';
import { Project, ContractStatus, LeadChannel, ProjectWorkType, Employee } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import {
  CheckCircle2, XCircle, ClipboardList, Trash2, Upload,
  ChevronDown, ChevronUp, User, Hash, Mail, Phone, MessageCircle,
  Send, Globe, Copy, Clock, MapPin, Pencil, Check,
  HardHat, FileText, UserPlus, X, Download,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useRole } from '@/contexts/RoleContext';
import { employeesApi } from '@/services/api';
import { installerAssignmentApi } from '@/services/api-extended';
import { surveyAssignmentApi } from '@/services/survey-assignment-api';
import { downloadCrewListPdf } from '@/services/crew-list-pdf-generator';
import { FileAttachmentRow } from './FileAttachmentRow';


/* ── Shared UI blocks ── */

function SectionCard({ title, children, icon, actions }: { title: string; children: React.ReactNode; icon?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {icon}
          <h4 className="typo-section-label">{title}</h4>
        </div>
        {actions}
      </div>
      {children}
    </div>
  );
}

function BoolField({ label, value }: { label: string; value: boolean }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="typo-descriptor">{label}</span>
      {value ? <CheckCircle2 size={14} className="text-status-success" /> : <XCircle size={14} className="text-status-error" />}
    </div>
  );
}

const CHANNEL_CONFIG: Record<LeadChannel, { label: string; icon: React.ReactNode; color: string }> = {
  email: { label: 'Входящее письмо', icon: <Mail size={14} />, color: 'bg-blue-500/10 text-blue-600 border-blue-500/20' },
  phone: { label: 'Входящий звонок', icon: <Phone size={14} />, color: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' },
  whatsapp: { label: 'WhatsApp', icon: <MessageCircle size={14} />, color: 'bg-green-500/10 text-green-600 border-green-500/20' },
  telegram: { label: 'Telegram', icon: <Send size={14} />, color: 'bg-sky-500/10 text-sky-600 border-sky-500/20' },
  website_form: { label: 'Форма на сайте → TG-бот', icon: <Globe size={14} />, color: 'bg-violet-500/10 text-violet-600 border-violet-500/20' },
};

const PROJECT_TYPE_LABELS: Record<ProjectWorkType, string> = {
  montazh_bao: 'Монтаж БАО', montazh_ktso: 'Монтаж КТСО', montazh_rspi: 'Монтаж РСПИ',
  montazh_tandem: 'Монтаж Тандем', montazh_oso: 'Монтаж ОСО', montazh_soue: 'Монтаж СОУЭ',
  montazh_sps: 'Монтаж СПС', proekt_rso: 'Проект РСО', proekt_rspi: 'Проект РСПИ',
  proekt_sps: 'Проект СПС', proekt_soue: 'Проект СОУЭ', proekt_oso: 'Проект ОСО',
  dodelka_bao: 'Доделка БАО', dodelka_ktso: 'Доделка КТСО', dodelka_rspi: 'Доделка РСПИ',
  dodelka_tandem: 'Доделка Тандем', dodelka_soue: 'Доделка СОУЭ', dodelka_oso: 'Доделка ОСО',
  dodelka_sps: 'Доделка СПС', to_bao: 'ТО БАО', to_ktso: 'ТО КТСО', to_rspi: 'ТО РСПИ',
  kanal_1_bao: '1 канал БАО', kanal_2_bao: '2 канала БАО', kanal_tandem: 'Канал Тандем',
  montazh_bao_kanal_3: 'Монтаж БАО + канал', otdelnaya_postavka: 'Поставка оборудования', other: 'Иной проект',
};

function SummaryRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-2 py-0.5">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}

const QUESTIONNAIRE_SYSTEM_LABELS: Record<string, string> = {
  fire: 'АПС',
  soue: 'СОУЭ',
  video: 'Видеонаблюдение',
  access: 'СКУД',
  alarm: 'ОС',
};

const QUESTIONNAIRE_OBJECT_TYPE_LABELS: Record<string, string> = {
  residential: 'Жилой',
  commercial: 'Коммерческий',
  industrial: 'Промышленный',
  social: 'Социальный',
  other: 'Другое',
};

function QuestionnaireSummary({
  data,
  project,
}: {
  data: NonNullable<Project['sales']['questionnaire_data']>;
  project: Project;
}) {
  const [expanded, setExpanded] = useState(false);
  const sites = project.sites ?? [];
  const siteData = data.sites_data ?? [];
  const questionnaireSites = siteData.length > 0
    ? siteData.map((savedSite) => ({
      site: sites.find((projectSite) => projectSite.id === savedSite.site_id),
      data: savedSite,
    }))
    : sites.map((site) => ({ site, data: undefined }));
  const displaySites = questionnaireSites.length > 0
    ? questionnaireSites
    : [{ site: undefined, data: undefined }];

  return (
    <div className="mt-2 p-3 rounded-lg bg-background space-y-3 typo-descriptor">
      <div className="space-y-1">
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Контакты</p>
        <SummaryRow label="ФИО" value={data.full_name || '—'} />
        <SummaryRow label="ИНН" value={data.inn || '—'} />
        <SummaryRow label="Телефон" value={data.contact_phone || '—'} />
        <SummaryRow label="Email" value={data.contact_email || '—'} />
      </div>

      <div className="space-y-2 border-t border-border pt-2" data-testid="questionnaire-summary-objects">
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          Объекты ({displaySites.length})
        </p>
        {displaySites.map(({ site, data: savedSite }, index) => {
          const isLegacy = !site && !savedSite;
          const objectName = savedSite?.object_name || (index === 0 ? data.object_name : '');
          const address = site?.address || (index === 0 ? data.object_address : '');
          const objectType = site?.object_type
            ? QUESTIONNAIRE_OBJECT_TYPE_LABELS[site.object_type] || site.object_type
            : 'Не указан';
          const systems = site?.systems?.length
            ? site.systems.map((system) => QUESTIONNAIRE_SYSTEM_LABELS[system] || system).join(', ')
            : 'Не указаны';
          return (
            <section key={savedSite?.site_id || site?.id || 'legacy-site'} className="rounded-md border border-border p-2.5 space-y-1">
              <p className="font-medium text-foreground">Объект {index + 1}{objectName ? ` · ${objectName}` : ''}</p>
              <SummaryRow label="Адрес" value={address || 'Не указан'} />
              <SummaryRow label="Тип" value={objectType} />
              <SummaryRow label="Статус" value={savedSite?.object_status === 'construction' ? 'Строительство' : 'Действующий'} />
              <SummaryRow label="Системы" value={systems} />
              <SummaryRow label="План БТИ" value={savedSite?.bti_plan_uploaded ? 'Загружен' : 'Не загружен'} />
              {isLegacy && <p className="text-xs text-muted-foreground">Данные сохранены в старом формате</p>}
            </section>
          );
        })}
      </div>

      {expanded && (
        <>
          <div className="border-t border-border pt-2 space-y-1">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Общие сведения о проекте</p>
            <SummaryRow label="Обследование" value={data.needs_survey ? (data.survey_stage === 'before_cp' ? 'До КП' : 'После КП') : 'Не нужно'} />
            <BoolField label="ТУ, ТТ" value={data.has_tu_tt} />
            <BoolField label="Проект РСО, ОСПИ" value={data.has_project_rso_ospi} />
            <BoolField label="Проект пожарной безопасности" value={data.has_fire_safety_project} />
            <BoolField label="ОСО / СОУЭ" value={data.has_voice_alert_system} />
            <BoolField label="СПС для РСПИ" value={data.has_fire_alarm_sps} />
            <BoolField label="РСПИ (1 канал)" value={data.has_rspi_one_channel} />
          </div>
          {data.project_types.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1">
              {data.project_types.map(t => (
                <Badge key={t} variant="outline" className="text-[10px]">{PROJECT_TYPE_LABELS[t]}</Badge>
              ))}
            </div>
          )}
          {data.client_reward && <SummaryRow label="Вознаграждение" value={data.client_reward} />}
        </>
      )}
      <button onClick={() => setExpanded(!expanded)} className="flex items-center gap-1 text-primary hover:underline mt-1">
        {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        {expanded ? 'Свернуть' : 'Подробнее'}
      </button>
    </div>
  );
}

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
  onQuizOpenChange?: (open: boolean) => void;
}

export function SalesQuizStageDetail({ project, onProjectUpdate, onQuizOpenChange }: Props) {
  const isOurContract = project.sales.contract_status === 'ours';
  const channel = CHANNEL_CONFIG[project.lead_channel];
  const createdDate = new Date(project.created_at);
  const now = new Date();
  const minutesAgo = Math.floor((now.getTime() - createdDate.getTime()) / (1000 * 60));
  const timeLabel = minutesAgo < 60 ? `${minutesAgo} мин. назад` : minutesAgo < 1440 ? `${Math.floor(minutesAgo / 60)} ч. назад` : `${Math.floor(minutesAgo / 1440)} дн. назад`;

  const [editing, setEditing] = useState(false);
  const [editData, setEditData] = useState({
    client_name: project.client_name,
    client_phone: project.client_phone || '',
    client_email: project.client_email || '',
    address: project.address,
    client_comment: project.client_comment || '',
  });

  const handleSave = () => {
    onProjectUpdate?.(editData);
    setEditing(false);
    toast.success('Данные клиента обновлены');
  };

  const handleStartEdit = () => {
    setEditData({
      client_name: project.client_name,
      client_phone: project.client_phone || '',
      client_email: project.client_email || '',
      address: project.address,
      client_comment: project.client_comment || '',
    });
    setEditing(true);
  };

  const needsInstaller = project.sales.questionnaire_data?.needs_survey === true;

  // Auto-open questionnaire on entering this stage if not yet filled
  useEffect(() => {
    if (!project.sales.questionnaire_filled) {
      onQuizOpenChange?.(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id, project.sales.questionnaire_filled]);

  return (
    <div className="space-y-4">
      <SectionCard title="Анкета-опросник" icon={<ClipboardList size={14} className="text-muted-foreground" />}>
        <BoolField label="Анкета заполнена" value={project.sales.questionnaire_filled} />
        {project.sales.questionnaire_data && <QuestionnaireSummary data={project.sales.questionnaire_data} project={project} />}
        {!project.sales.questionnaire_filled ? (
          <Button variant="outline" size="sm" className="mt-2 gap-1.5" onClick={() => onQuizOpenChange?.(true)}>
            <ClipboardList size={14} /> Заполнить анкету
          </Button>
        ) : (
          <div className="flex items-center gap-2 mt-1">
            <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={() => onQuizOpenChange?.(true)}>
              <ClipboardList size={14} /> Редактировать
            </Button>
            <Button variant="ghost" size="sm" className="gap-1.5 text-destructive hover:text-destructive" onClick={() => {
              onProjectUpdate?.({ sales: { ...project.sales, questionnaire_filled: false, questionnaire_data: undefined, cp_status: 'none', cp_generated: false } });
              toast.success('Анкета и КП очищены');
            }}>
              <Trash2 size={14} /> Очистить
            </Button>
          </div>
        )}
      </SectionCard>

      {/* ── Contract Type Selection ── */}
      <SectionCard title="Тип договора" icon={<FileText size={14} className="text-muted-foreground" />}>
        <p className="typo-descriptor mb-3">Выберите, чей договор будет использоваться: наш типовой или предоставленный заказчиком.</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              onProjectUpdate?.({ sales: { ...project.sales, contract_status: 'ours', ai_contract_review: undefined, contract_generated: false } });
              toast.success('Выбран наш договор');
            }}
            className={cn(
              'flex flex-col items-start gap-1 p-3 rounded-lg border text-left transition-colors',
              project.sales.contract_status === 'ours'
                ? 'border-primary bg-primary/5'
                : 'border-border bg-background hover:border-primary/40'
            )}
          >
            <div className="flex items-center gap-2">
              {project.sales.contract_status === 'ours' && <Check size={14} className="text-primary" />}
              <span className="typo-text font-medium">Наш договор</span>
            </div>
            <span className="typo-descriptor">Сформируем договор по нашему шаблону</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onProjectUpdate?.({ sales: { ...project.sales, contract_status: 'client', contract_generated: false } });
              toast.success('Выбран договор заказчика');
            }}
            className={cn(
              'flex flex-col items-start gap-1 p-3 rounded-lg border text-left transition-colors',
              project.sales.contract_status === 'client'
                ? 'border-primary bg-primary/5'
                : 'border-border bg-background hover:border-primary/40'
            )}
          >
            <div className="flex items-center gap-2">
              {project.sales.contract_status === 'client' && <Check size={14} className="text-primary" />}
              <span className="typo-text font-medium">Договор заказчика</span>
            </div>
            <span className="typo-descriptor">Загрузим и проверим договор клиента</span>
          </button>
        </div>
      </SectionCard>

      {/* ── Обследование объекта до КП ── */}
      <SurveyBlock project={project} onProjectUpdate={onProjectUpdate} />

      {/* ── Installer Assignment Workflow ── */}
      <InstallerAssignmentBlock project={project} onProjectUpdate={onProjectUpdate} needsInstaller={needsInstaller} />


      <div className="p-3 rounded-xl bg-muted/50 border border-border">
        <p className="typo-descriptor">
          <span className="font-medium text-foreground">Условие перехода →</span> Для перемещения в «Выставление КП» необходимо заполнить анкету-опросник
          {project.sales.questionnaire_data?.needs_survey && project.sales.questionnaire_data?.survey_stage === 'before_cp'
            ? ' и провести обследование объекта.'
            : '.'}
        </p>
      </div>
    </div>
  );
}

// ── Обследование объекта до КП (бесплатный выезд инженера) ──
function SurveyBlock({ project, onProjectUpdate }: {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}) {
  const sales = project.sales;
  const q = sales.questionnaire_data;
  const beforeCp = q?.needs_survey === true && q?.survey_stage === 'before_cp';
  const [result, setResult] = useState(sales.survey_result || '');
  const { role } = useRole();
  const [engineers, setEngineers] = useState<Employee[]>([]);
  const canRequest = role === 'head_manager' || role === 'object_manager';
  const canAssign = role === 'tech_director' || role === 'director' || role === 'deputy_director';
  const surveyRequested = sales.survey_requested || !!sales.survey_engineer_id;

  useEffect(() => { if (canAssign && !sales.survey_engineer_id) employeesApi.getByRole('engineer').then(setEngineers).catch(() => setEngineers([])); }, [canAssign, sales.survey_engineer_id]);

  useEffect(() => {
    setResult(sales.survey_result || '');
  }, [sales.survey_result]);

  const patch = (updates: Partial<Project['sales']>) => {
    onProjectUpdate?.({ sales: { ...sales, ...updates } });
  };

  const attachmentsReady = !!sales.survey_photos_uploaded && !!sales.survey_schemes_uploaded;
  const canComplete = !!sales.survey_date && !!sales.survey_engineer_id && attachmentsReady && result.trim().length > 0;
  const done = !!sales.survey_completed_at;

  if (!q?.needs_survey) {
    return (
      <SectionCard title="Обследование объекта" icon={<MapPin size={14} className="text-muted-foreground" />}>
        <p className="typo-descriptor text-muted-foreground">
          По итогам анкеты бесплатное обследование не требуется. Включить его можно в анкете-опроснике.
        </p>
      </SectionCard>
    );
  }

  return (
    <SectionCard
      title="Обследование объекта"
      icon={<MapPin size={14} className="text-muted-foreground" />}
      actions={
        done
          ? <Badge variant="secondary" className="gap-1"><CheckCircle2 size={12} /> Проведено</Badge>
          : <Badge variant="outline">{beforeCp ? 'До КП' : 'После КП'}</Badge>
      }
    >
      <div className="space-y-3">
        {beforeCp && !done && (
          <div className="p-2.5 rounded-lg border border-status-warning/30 bg-status-warning/5">
            <p className="typo-descriptor text-status-warning font-medium">
              Бесплатный выезд инженера обязателен до формирования КП — переход в «Выставление КП» заблокирован.
            </p>
          </div>
        )}

        {!sales.survey_requested ? (canRequest ? <Button variant="outline" size="sm" className="gap-1.5" onClick={() => surveyAssignmentApi.request(project.id).then(() => { patch({ survey_requested: true }); toast.success('Запрос на инженера отправлен техническому директору'); }).catch(() => toast.error('Не удалось отправить запрос'))}><UserPlus size={14} /> Запросить инженера</Button> : <p className="typo-descriptor text-muted-foreground">Запрос на назначение инженера отправляет менеджер проекта.</p>) : !sales.survey_engineer_id ? (canAssign ? <SurveyEngineerAssignment engineers={engineers} project={project} onProjectUpdate={onProjectUpdate} /> : <div className="p-3 rounded-lg border border-status-warning/30 bg-status-warning/5"><p className="typo-descriptor text-status-warning font-medium">Ожидание назначения технического директора</p><p className="typo-descriptor text-muted-foreground mt-1">Запрос отправлен. Назначение появится здесь автоматически.</p></div>) : <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-background"><div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0"><MapPin size={16} className="text-primary" /></div><div className="flex-1 min-w-0"><p className="typo-text font-medium">{sales.survey_engineer_name}</p><p className="typo-descriptor">Инженер обследования</p></div><Badge variant="default" className="shrink-0">Назначен</Badge>{canAssign && <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={async () => { if (!window.confirm('Снять назначение инженера?')) return; await surveyAssignmentApi.unassign(project.id); patch({ survey_engineer_id: undefined, survey_engineer_name: undefined }); toast.success('Назначение снято'); }}><X size={14} /></Button>}</div>}

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="typo-text font-medium">Дата обследования</Label>
            <Input
              type="date"
              value={sales.survey_date ? sales.survey_date.slice(0, 10) : ''}
              onChange={e => patch({ survey_date: e.target.value || undefined })}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="typo-text font-medium">Инженер</Label>
            <div className="h-9 flex items-center px-3 rounded-md border border-border text-sm">{sales.survey_engineer_name || 'Назначение через запрос'}</div>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="typo-text font-medium">Материалы обследования</Label>
          <div className="space-y-1.5">
            <FileAttachmentRow
              name="Фотографии объекта"
              uploaded={!!sales.survey_photos_uploaded}
              projectId={project.id}
              category="survey_photos"
              accept="image/*"
              multiple
              onUpload={() => patch({ survey_photos_uploaded: true })}
              onDelete={() => patch({ survey_photos_uploaded: false })}
            />
            <FileAttachmentRow
              name="Видео обхода (при необходимости)"
              uploaded={!!sales.survey_video_uploaded}
              projectId={project.id}
              category="survey_video"
              accept="video/*"
              multiple
              onUpload={() => patch({ survey_video_uploaded: true })}
              onDelete={() => patch({ survey_video_uploaded: false })}
            />
            <FileAttachmentRow
              name="Схемы и планы с замерами"
              uploaded={!!sales.survey_schemes_uploaded}
              projectId={project.id}
              category="survey_schemes"
              accept="application/pdf,image/*"
              multiple
              onUpload={() => patch({ survey_schemes_uploaded: true })}
              onDelete={() => patch({ survey_schemes_uploaded: false })}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="typo-text font-medium">Результат обследования</Label>
          <Textarea
            placeholder="Что установлено на объекте, что требуется, особенности монтажа..."
            value={result}
            onChange={e => setResult(e.target.value)}
            onBlur={() => { if (result !== (sales.survey_result || '')) patch({ survey_result: result }); }}
            rows={3}
          />
        </div>

        {done ? (
          <div className="flex items-center justify-between gap-2">
            <p className="typo-descriptor">
              Проведено {new Date(sales.survey_completed_at!).toLocaleDateString('ru-RU')}
              {sales.survey_engineer_name ? ` · ${sales.survey_engineer_name}` : ''}
            </p>
            <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => {
              patch({ survey_completed_at: undefined });
              toast.success('Обследование возвращено в работу');
            }}>
              Отменить отметку
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              className="gap-1.5"
              disabled={!canComplete}
              onClick={() => {
                patch({ survey_result: result, survey_completed_at: new Date().toISOString() });
                toast.success('Обследование отмечено проведённым');
              }}
            >
              <CheckCircle2 size={14} /> Обследование проведено
            </Button>
            {!canComplete && (
              <span className="typo-descriptor text-muted-foreground">
                Нужны дата, инженер, фото, схемы и результат
              </span>
            )}
          </div>
        )}
      </div>
    </SectionCard>
  );
}

function SurveyEngineerAssignment({ engineers, project, onProjectUpdate }: { engineers: Employee[]; project: Project; onProjectUpdate?: (updates: Partial<Project>) => void }) {
  const [selected, setSelected] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const result = await surveyAssignmentApi.assign(project.id, selected) as { employee_name?: string };
      const engineer = engineers.find(item => item.id === selected);
      onProjectUpdate?.({ sales: { ...project.sales, survey_requested: true, survey_engineer_id: selected, survey_engineer_name: result?.employee_name || engineer?.name } });
      toast.success('Инженер обследования назначен');
    } catch { toast.error('Не удалось назначить инженера'); } finally { setSaving(false); }
  };
  return <div className="p-3 rounded-lg border border-primary/30 bg-primary/5 space-y-2">
    <p className="typo-descriptor font-medium">Назначить инженера</p>
    <p className="typo-descriptor text-muted-foreground">Выберите сотрудника для обследования объекта.</p>
    <Select value={selected} onValueChange={setSelected} disabled={saving}>
      <SelectTrigger aria-label="Выберите инженера"><SelectValue placeholder="Выберите инженера" /></SelectTrigger>
      <SelectContent>{engineers.map(engineer => <SelectItem key={engineer.id} value={engineer.id}>{engineer.name}</SelectItem>)}</SelectContent>
    </Select>
    <Button size="sm" className="gap-1.5" disabled={!selected || saving} onClick={save}><Check size={14} /> {saving ? 'Сохранение...' : 'Подтвердить назначение'}</Button>
  </div>;
}


// ── Installer Assignment Block ──
// Manager → request, Tech Director (head installer) → assigns engineer from list
function InstallerAssignmentBlock({ project, onProjectUpdate, needsInstaller }: {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
  needsInstaller: boolean;
}) {
  const { role } = useRole();
  const sales = project.sales;
  const canRequestInstaller = role === 'head_manager' || role === 'object_manager';
  const canAssignInstaller = role === 'director' || role === 'deputy_director' || role === 'tech_director';

  const handleUnassign = () => {
    onProjectUpdate?.({
      sales: {
        ...sales,
        installer_assigned_id: undefined,
        installer_assigned_name: undefined,
        installer_crew_document_ready: false,
        installer_crew_document_sent: false,
      },
    });
    toast.success('Назначение снято');
  };

  return (
    <SectionCard title="Назначение монтажника" icon={<HardHat size={14} className="text-muted-foreground" />}>
      {!needsInstaller && !sales.installer_requested && (
        <p className="typo-descriptor text-muted-foreground mb-2">
          По итогам анкеты обследование не требуется. Если монтажник нужен — отправьте заявку.
        </p>
      )}

      {!sales.installer_requested ? (
        canRequestInstaller ? (
          <Button variant="outline" size="sm" className="gap-1.5 mt-2" onClick={() => {
            installerAssignmentApi.request(project.id).then(() => {
              onProjectUpdate?.({ sales: { ...sales, installer_requested: true } });
              toast.success('Заявка на монтажника отправлена начальнику. Ему создана задача с выбором сотрудника.');
            }).catch(() => toast.error('Не удалось отправить заявку на монтажника'));
          }}>
            <UserPlus size={14} /> Запросить монтажника
          </Button>
        ) : (
          <p className="typo-descriptor text-muted-foreground mt-2">
            Назначение монтажника ещё не запрошено. Заявку отправляет главный менеджер или менеджер объекта.
          </p>
        )
      ) : !sales.installer_assigned_id ? (
        canAssignInstaller
          ? <InlineInstallerAssignment project={project} onProjectUpdate={onProjectUpdate} />
          : <div className="p-3 rounded-lg border border-status-warning/30 bg-status-warning/5">
              <p className="typo-descriptor text-status-warning font-medium">Ожидание назначения от начальника монтажников</p>
              <p className="typo-descriptor text-muted-foreground mt-1">Задача отправлена начальнику монтажников. Назначение появится здесь автоматически.</p>
            </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-background">
            <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <HardHat size={16} className="text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="typo-text font-medium">{sales.installer_assigned_name}</p>
              <p className="typo-descriptor">Монтажник</p>
            </div>
            <Badge variant="default" className="shrink-0">Назначен</Badge>
            {canAssignInstaller && (
              <Button
                variant="ghost"
                size="icon"
                className="shrink-0 h-8 w-8 text-muted-foreground hover:text-destructive"
                onClick={handleUnassign}
              >
                <X size={14} />
              </Button>
            )}
          </div>

          {sales.installer_crew_document_ready && (
            <div className="p-3 rounded-lg border border-border bg-background space-y-2">
              <div className="flex items-center gap-2">
                <FileText size={14} className="text-primary" />
                <span className="typo-text font-medium">Список сотрудников для клиента</span>
              </div>
              <p className="typo-descriptor">PDF со списком всех сотрудников по проекту сформирован автоматически. Скачайте и отправьте заказчику.</p>
              <div className="flex items-center gap-2 flex-wrap">
                <Button variant="outline" size="sm" className="gap-1.5" onClick={() => {
                  downloadCrewListPdf(project);
                  toast.success('PDF со списком сотрудников скачан');
                }}>
                  <Download size={14} /> Скачать PDF
                </Button>
                {sales.installer_crew_document_sent ? (
                  <Badge variant="secondary" className="gap-1">
                    <CheckCircle2 size={12} /> Отправлен клиенту
                  </Badge>
                ) : (
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={() => {
                    onProjectUpdate?.({ sales: { ...sales, installer_crew_document_sent: true } });
                    toast.success('Отмечено как отправленное клиенту');
                  }}>
                    <Send size={14} /> Отметить отправленным
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </SectionCard>
  );
}

function InlineInstallerAssignment({ project, onProjectUpdate }: {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}) {
  const [installers, setInstallers] = useState<Employee[]>([]);
  const [selected, setSelected] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    employeesApi.getByRole('installation_team').then(async (team) =>
      team.length > 0 ? team : employeesApi.getByRole('engineer')
    ).then(setInstallers).finally(() => setLoading(false));
  }, []);

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const result = await installerAssignmentApi.assign(project.id, selected);
      const installer = installers.find(candidate => candidate.id === selected);
      onProjectUpdate?.({
        sales: {
          ...project.sales,
          installer_requested: true,
          installer_assigned_id: selected,
          installer_assigned_name: result?.employee_name || installer?.name,
          installer_crew_document_ready: true,
        },
      });
      toast.success('Монтажник назначен');
    } catch (error) {
      console.error('[InlineInstallerAssignment] save failed', error);
      toast.error('Не удалось сохранить назначение');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="!pointer-events-auto p-3 rounded-lg border border-primary/30 bg-primary/5 space-y-2">
      <p className="typo-descriptor font-medium">Назначить монтажника</p>
      <p className="typo-descriptor text-muted-foreground">Выберите сотрудника монтажной бригады.</p>
      <Select value={selected} onValueChange={setSelected} disabled={loading || saving}>
        <SelectTrigger className="!flex" aria-label="Выберите монтажника">
          <SelectValue placeholder={loading ? 'Загрузка...' : 'Выберите монтажника'} />
        </SelectTrigger>
        <SelectContent>
          {installers.map((installer) => <SelectItem key={installer.id} value={installer.id}>{installer.name}</SelectItem>)}
        </SelectContent>
      </Select>
      <Button size="sm" className="!inline-flex gap-1.5" disabled={!selected || saving} onClick={save}>
        <Check size={14} /> {saving ? 'Сохранение...' : 'Подтвердить назначение'}
      </Button>
    </div>
  );
}
