import { useEffect, useMemo, useRef, useState } from 'react';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Briefcase,
  Clock,
  FolderOpen,
  Layers,
  AlertTriangle,
  Circle,
  CheckSquare,
  Square,
  FileText,
  Trash2,
  Wallet,
  ArrowRight,
  ArrowLeft,
  FileSignature,
  Upload,
  Loader2,
  Download,
  ExternalLink,
  HardHat,
  Plus,
  CalendarDays,
} from 'lucide-react';
import { toast } from 'sonner';
import { getTaskStatusOverrides, saveTaskStatusOverride } from '@/services/task-status-overrides';
import { cn } from '@/lib/utils';
import { monthlyApi, monthlyFilesApi } from '@/services/monthly-projects';
import { filesApi, employeesApi } from '@/services/api';
import { getExtFromName } from '@/hooks/useProjectFiles';
import type { Employee } from '@/types/project';
import { CP_OUTCOME_LABELS, type CPApprovalOutcome } from '@/types/project';
import { TASK_STATUS_LABEL } from '@/types/project-tasks';
import type {
  MonthlyProject,
  MonthlyServiceCycle,
  MonthlyServiceStatus,
  MonthlyDocument,
  MonthlyCPState,
  MonthlyCPVersion,
  MonthlyCPOutcomeEntry,
} from '@/types/monthly-project';
import { MONTHLY_COLUMNS, MONTHLY_LIFECYCLE_LABELS } from '@/types/monthly-project';
import { MonthlyLifecycleCard } from '@/components/monthly/MonthlyLifecycleCard';
import { MonthlyHistoryTab } from '@/components/monthly/MonthlyHistoryTab';
import { useAuth } from '@/contexts/AuthContext';
import { EngineerShortSurveyModal, EngineerFullSurveyModal } from './EngineerSurveyModals';
import { useRole } from '@/contexts/RoleContext';
import { EntityComments } from '@/components/comments/EntityComments';
import { ObjectPassportLinkCard } from '@/components/project/ProjectObjectPassportCard';
import { BillingDaySelect, formatBillingDay } from '@/components/monthly/BillingDaySelect';
import { MonthlyCPModal } from '@/components/monthly/MonthlyCPModal';
import { MonthlyCycleTab } from '@/components/monthly/MonthlyCycleTab';
import { MonthlyTariffCard } from '@/components/monthly/MonthlyTariffCard';
import { ContractModal } from '@/components/documents/ContractModal';
import { contractFileUploadErrorMessage } from '@/services/contract-save-error';
import { buildStageTasks, ROLE, type StageTask, type ManualCtl } from '@/services/monthly-tasks';
import { TaskCreateDialog } from '@/components/tasks/TaskCreateDialog';
import {
  monthlyManualTasksApi,
  subscribeMonthlyManualTasks,
  MONTHLY_PRIORITY_LABEL,
  type MonthlyManualTask,
} from '@/services/monthly-manual-tasks';
import { resolveBackendAssetUrl } from '@/services/asset-url';




function resolveFileUrl(url?: string): string | undefined {
  return resolveBackendAssetUrl(url);
}
const CP_CATEGORY = 'cp';

interface Props {
  project: MonthlyProject | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

const SERVICE_LABELS: Record<keyof MonthlyProject['services'], string> = {
  apu: 'АПУ',
  rspi: 'РСПИ',
  fire: 'Пожарка',
  channels: 'Каналы связи',
};

const statusLabel = (s: MonthlyServiceStatus) =>
  MONTHLY_COLUMNS.find((c) => c.key === s)?.title ?? s;

/** Этапы, на которых показываем ответственного инженера и анкету выезда. */
const ENGINEER_STAGES: MonthlyServiceStatus[] = ['work_start', 'recurring', 'payment', 'completed'];

const NEXT_STATUS: Partial<Record<MonthlyServiceStatus, MonthlyServiceStatus>> = {
  cp: 'contract_draft',
  contract_draft: 'draft',
  draft: 'work_start',
  work_start: 'recurring',
  recurring: 'payment',
  payment: 'recurring',
};

/** Возврат карточки на предыдущий этап (например, договор нужно переделать). */
const PREV_STATUS: Partial<Record<MonthlyServiceStatus, MonthlyServiceStatus>> = {
  contract_draft: 'cp',
  draft: 'contract_draft',
  work_start: 'draft',
};




const paymentBadge = (s: MonthlyProject['payment_status']) => {
  if (s === 'paid') return <Badge className="bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/15">Оплачено</Badge>;
  if (s === 'overdue') return <Badge variant="destructive">Просрочка</Badge>;
  return <Badge variant="secondary">Не оплачено</Badge>;
};

function TaskCard({ task }: { task: StageTask }) {
  const isDone = task.done;
  return (
    <div className={cn(
      'flex items-center gap-2.5 py-2 px-2.5 rounded-lg typo-text border',
      isDone ? 'border-border/50 bg-transparent' : 'border-border bg-card',
    )}>
      {isDone ? (
        task.toggleable && task.onToggle ? (
          <button onClick={task.onToggle} className="shrink-0 hover:text-primary transition-colors">
            <CheckSquare size={14} className="text-status-success" />
          </button>
        ) : (
          <CheckSquare size={14} className="text-status-success shrink-0" />
        )
      ) : task.toggleable && task.onToggle ? (
        <button onClick={task.onToggle} className="shrink-0 hover:text-primary transition-colors">
          <Square size={14} className="text-muted-foreground" />
        </button>
      ) : (
        <Circle size={14} className="text-muted-foreground shrink-0" />
      )}
      <div className="flex-1 min-w-0">
        <span className={cn(isDone ? 'text-muted-foreground line-through' : 'text-foreground')}>
          {task.title}
        </span>
        {task.hint && (
          <div className="typo-descriptor text-[12px] text-muted-foreground mt-0.5">{task.hint}</div>
        )}
      </div>
      <Badge variant={isDone ? 'secondary' : 'outline'} className="shrink-0">{task.assignee}</Badge>
    </div>
  );
}

/** Слот вложений уровня проекта (без цикла) — например анкета выезда. */
function ProjectAttachSlot({
  project,
  label,
  docType,
  accept,
  disabled,
  hint,
}: {
  project: MonthlyProject;
  label: string;
  docType: MonthlyDocument['type'];
  accept?: string;
  disabled?: boolean;
  hint?: string;
}) {
  const inputId = `monthly-upload-${project.id}-${docType}`;
  const items = project.documents.filter((d) => !d.cycle_id && d.type === docType);

  const handleFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    let ok = 0;
    for (const file of Array.from(list)) {
      try {
        await monthlyFilesApi.upload(project.id, null, docType, file);
        ok++;
      } catch (error) {
        toast.error(
          docType === 'contract'
            ? contractFileUploadErrorMessage(error, file.name)
            : `Не удалось загрузить «${file.name}»`,
        );
      }
    }
    if (ok > 0) toast.success(ok === 1 ? 'Файл загружен' : `Загружено файлов: ${ok}`);
  };

  return (
    <div className="rounded-md border border-dashed border-border/70 p-2.5 space-y-2 bg-muted/20">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-foreground">{label}</div>
          {hint && <div className="typo-descriptor text-[12px] text-muted-foreground">{hint}</div>}
        </div>
        {!disabled && (
          <>
            <input
              id={inputId}
              type="file"
              multiple
              className="sr-only"
              accept={accept || '.xls,.xlsx,.csv,application/pdf'}
              onChange={(e) => {
                const list = e.target.files;
                handleFiles(list).finally(() => {
                  e.target.value = '';
                });
              }}
            />
            <label
              htmlFor={inputId}
              className="inline-flex shrink-0 items-center h-7 px-2 text-xs rounded-md border border-border bg-background hover:bg-muted cursor-pointer"
            >
              <Upload size={12} className="mr-1" /> Загрузить
            </label>
          </>
        )}
      </div>
      {items.length === 0 ? (
        <div className="text-xs text-muted-foreground">Файлов пока нет</div>
      ) : (
        <div className="space-y-1">
          {items.map((d) => {
            const url = d.data_url || resolveFileUrl(d.file_url);
            return (
              <div key={d.id} className="flex items-center gap-2 text-xs bg-background border border-border rounded px-2 py-1">
                <FileText size={12} className="text-muted-foreground shrink-0" />
                <span className="truncate flex-1" title={d.name}>{d.name}</span>
                {url && (
                  <a href={url} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-foreground" title="Открыть">
                    <ExternalLink size={12} />
                  </a>
                )}
                {url && (
                  <a href={url} download={d.name} className="text-muted-foreground hover:text-foreground" title="Скачать">
                    <Download size={12} />
                  </a>
                )}
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => monthlyFilesApi.remove(project.id, d.id).catch(() => toast.error('Не удалось удалить файл'))}
                    className="text-muted-foreground hover:text-status-error"
                    title="Удалить"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function MonthlyProjectSheet({ project, open, onOpenChange }: Props) {
  const { role } = useRole();
  const { user } = useAuth();
  const userName = user?.name || user?.username;
  const [historyTick, setHistoryTick] = useState(0);
  const bumpHistory = () => setHistoryTick((n) => n + 1);
  const canManage = ['director', 'deputy_director', 'head_manager', 'object_manager', 'admin', 'chief_accountant', 'accountant'].includes(role ?? '');
  const isEngineer = role === 'engineer';

  const [shortSurvey, setShortSurvey] = useState<{ p: MonthlyProject; c: MonthlyServiceCycle } | null>(null);
  const [fullSurvey, setFullSurvey] = useState<MonthlyProject | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Partial<MonthlyProject>>({});
  const [showCloseForm, setShowCloseForm] = useState(false);
  const [cpEdit, setCpEdit] = useState(false);
  const [contractOpen, setContractOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnReason, setReturnReason] = useState('');



  const [engineers, setEngineers] = useState<Employee[]>([]);
  useEffect(() => {
    if (!open) return;
    employeesApi.getAll()
      .then((list) => setEngineers(list.filter((e) => e.role === 'engineer' && e.is_active !== false)))
      .catch(() => setEngineers([]));
  }, [open]);

  const [uploading, setUploading] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  // Run scheduler when opening so cycles/overdue reflect current date.
  useEffect(() => {
    if (open && project?.id) monthlyApi.tick();
  }, [open, project?.id]);

  // Manual stage checklist (persisted via the shared task-status-override table)
  const [overrides, setOverrides] = useState(getTaskStatusOverrides);
  useEffect(() => {
    const h = () => setOverrides(getTaskStatusOverrides());
    window.addEventListener('task-status-override-changed', h);
    return () => window.removeEventListener('task-status-override-changed', h);
  }, []);

  const manualCtl = useMemo(() => {
    const prefix = `monthly:${project?.id ?? ''}:`;
    return {
      canEdit: canManage || isEngineer,
      isDone: (key: string) => overrides[prefix + key] === 'done',
      toggle: (key: string) =>
        saveTaskStatusOverride(prefix + key, overrides[prefix + key] === 'done' ? null : 'done'),
    };
  }, [project?.id, canManage, isEngineer, overrides]);

  const tasks = useMemo(
    () => (project ? buildStageTasks(project, canManage, manualCtl) : []),
    [project, canManage, manualCtl],
  );
  const doneCount = tasks.filter((t) => t.done).length;

  // Ручные задачи по договору ТО (роль + сотрудник + дедлайн + приоритет)
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [manualTasks, setManualTasks] = useState(() => monthlyManualTasksApi.list());
  useEffect(() => subscribeMonthlyManualTasks(() => setManualTasks(monthlyManualTasksApi.list())), []);
  useEffect(() => {
    if (open) void monthlyManualTasksApi.refresh();
  }, [open]);
  const customTasks: MonthlyManualTask[] = useMemo(
    () => manualTasks.filter(task => task.monthly_project_id === project?.id),
    [project?.id, manualTasks],
  );



  if (!project) return null;

  const daysToEnd = project.contract_end_date
    ? Math.round((new Date(project.contract_end_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    : null;
  const openCycle = [...project.cycles].reverse().find((c) => !c.survey?.submitted_at);

  // Progress across the 4 columns + inner task ratio (mirrors ProjectSheet)
  const columns: MonthlyServiceStatus[] = ['work_start', 'recurring', 'payment'];
  const idx = columns.indexOf(project.status);
  const stageRatio = tasks.length ? doneCount / tasks.length : 0;
  const isCompleted = project.status === 'completed' || project.status === 'archived';
  const progress = idx < 0
    ? isCompleted ? 100 : 0
    : Math.round(((idx + stageRatio) / columns.length) * 100);

  const startEdit = () => {
    setDraft({
      title: project.title,
      client_name: project.client_name,
      client_inn: project.client_inn,
      client_bik: project.client_bik,
      client_account: project.client_account,
      client_email: project.client_email,
      client_phone: project.client_phone,
      contract_start_date: project.contract_start_date,
      contract_end_date: project.contract_end_date,
      billing_day: project.billing_day,
      monthly_amount: project.monthly_amount,
      payment_deadline_days: project.payment_deadline_days,
      notes: project.notes,
    });
    setEditing(true);
  };

  const saveEdit = () => {
    monthlyApi.update(project.id, draft);
    toast.success('Изменения сохранены');
    setEditing(false);
  };

  /** Подписание договора подтверждено вручную ответственным */
  const signed = manualCtl.isDone('sign-contract');

  const moveNext = () => {
    const next = NEXT_STATUS[project.status];
    if (!next) return;
    if (project.status === 'cp' && project.cp?.outcome !== 'approved') {
      toast.error('Сначала зафиксируйте итог согласования КП: «Согласовано»');
      return;
    }
    if (project.status === 'draft' && !signed) {
      toast.error('Сначала подтвердите подписание договора');
      return;
    }
    const from = project.status;
    monthlyApi.update(project.id, { status: next });
    void monthlyApi.log(
      project.id,
      `Перемещён из «${statusLabel(from)}» в «${statusLabel(next)}»`,
      userName,
      { from, to: next },
    ).then(bumpHistory);
    toast.success(`Проект перемещён в «${statusLabel(next)}»`);
  };

  const movePrev = () => {
    const prev = PREV_STATUS[project.status];
    if (!prev) return;
    const from = project.status;
    monthlyApi.update(project.id, { status: prev });
    void monthlyApi.log(
      project.id,
      `Возвращён из «${statusLabel(from)}» в «${statusLabel(prev)}»${returnReason.trim() ? `: ${returnReason.trim()}` : ''}`,
      userName,
      { from, to: prev },
    ).then(bumpHistory);
    setReturnOpen(false);
    setReturnReason('');
    toast.success(`Возвращён в «${statusLabel(prev)}»`);
  };


  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full sm:max-w-[640px] flex flex-col p-0 gap-0 overflow-visible">
          {/* Header — same layout as ProjectSheet */}
          <div className="px-5 pt-5 pb-3 border-b border-border shrink-0">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="flex-1 min-w-0">
                <h2 className="typo-h3 truncate">{project.title}</h2>
                <p className="typo-descriptor mt-0.5 truncate">
                  {project.addresses[0]?.address ?? project.client_name}
                  {project.addresses.length > 1 && (
                    <span className="ml-1 text-muted-foreground">+{project.addresses.length - 1}</span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 mb-3">
              <span className="status-chip bg-secondary text-secondary-foreground">
                {statusLabel(project.status)}
              </span>
              {paymentBadge(project.payment_status)}
              {project.force_majeure && (
                <span className="status-chip bg-status-error-bg text-status-error inline-flex items-center gap-1">
                  <AlertTriangle size={12} /> Форс-мажор
                </span>
              )}
              {(project.lifecycle_state ?? 'active') !== 'active' && (
                <span
                  className={
                    project.lifecycle_state === 'suspended'
                      ? 'status-chip bg-status-warning-bg text-status-warning'
                      : 'status-chip bg-status-error-bg text-status-error'
                  }
                >
                  {MONTHLY_LIFECYCLE_LABELS[project.lifecycle_state ?? 'active']}
                </span>
              )}
              {project.engineer_name && (
                <span className="status-chip bg-secondary text-secondary-foreground inline-flex items-center gap-1" title="Ответственный инженер">
                  <HardHat size={12} /> {project.engineer_name}
                </span>
              )}
              <span className="typo-descriptor ml-auto">{progress}%</span>
            </div>

            <Progress value={progress} className="h-1.5" />

            {daysToEnd !== null && daysToEnd <= 45 && daysToEnd > 0 && (
              <div className="mt-3 text-xs bg-amber-500/10 text-amber-700 rounded-md p-2">
                ⚠️ Договор истекает через {daysToEnd} дн.
                {canManage && (
                  <Button
                    variant="link"
                    size="sm"
                    className="h-auto p-0 ml-2 text-amber-700"
                    onClick={() => {
                      monthlyApi.renew(project.id);
                      toast.success('Создано перезаключение');
                      onOpenChange(false);
                    }}
                  >
                    перезаключить
                  </Button>
                )}
              </div>
            )}
          </div>

          <Tabs defaultValue="workspace" className="flex-1 flex flex-col min-h-0">
            <div className="px-5 pt-3 pb-1 shrink-0">
              <TabsList className="w-full grid grid-cols-5 h-10">
                <TabsTrigger value="workspace" className="gap-1.5 py-2 text-xs sm:text-sm">
                  <Briefcase size={14} /> <span className="hidden xs:inline">Рабочий стол</span><span className="xs:hidden">Стол</span>
                </TabsTrigger>
                <TabsTrigger value="cycles" className="gap-1.5 py-2 text-xs sm:text-sm">
                  <Clock size={14} /> Циклы
                </TabsTrigger>
                <TabsTrigger value="documents" className="gap-1.5 py-2 text-xs sm:text-sm">
                  <FolderOpen size={14} /> <span className="hidden xs:inline">Документы</span><span className="xs:hidden">Док-ты</span>
                </TabsTrigger>
                <TabsTrigger value="services" className="gap-1.5 py-2 text-xs sm:text-sm">
                  <Layers size={14} /> Услуги
                </TabsTrigger>
                <TabsTrigger value="history" className="gap-1.5 py-2 text-xs sm:text-sm">
                  <Clock size={14} /> История
                </TabsTrigger>
              </TabsList>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {/* WORKSPACE */}
              <TabsContent value="workspace" className="mt-0 space-y-4">
                {(canManage || isEngineer) && (
                  <div className="flex justify-end">
                    <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setTaskDialogOpen(true)}>
                      <Plus size={14} />
                      Поставить задачу
                    </Button>
                  </div>
                )}
                {/* Stage task list — same shape as ProjectSheet */}
                <section className="rounded-lg border border-border bg-card p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="typo-section-label">
                      Задачи этапа ({doneCount}/{tasks.length})
                    </h4>
                    <span className="typo-descriptor">{statusLabel(project.status)}</span>
                  </div>
                  <div className="space-y-1">
                    {tasks.map((t) => <TaskCard key={t.id} task={t} />)}
                    {tasks.length === 0 && (
                      <div className="text-sm text-muted-foreground text-center py-6">
                        Для этого этапа задач нет
                      </div>
                    )}
                  </div>

                  {/* Поставленные задачи */}
                  <div className="mt-4 pt-3 border-t border-border">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="typo-section-label">Поставленные задачи ({customTasks.length})</h4>
                    </div>

                    <div className="space-y-1">
                      {customTasks.map((t) => {
                        const isDone = t.status === 'done';
                        return (
                          <div
                            key={t.id}
                            className={cn(
                              'flex items-center gap-2.5 py-2 px-2.5 rounded-lg typo-text border',
                              isDone
                                ? 'border-border/50 bg-transparent'
                                : t.priority === 'critical'
                                  ? 'border-status-error/50 bg-status-error/5'
                                  : 'border-border bg-card',
                            )}
                          >
                            {!t.assignee_employee_id && <button
                              className="shrink-0 hover:text-primary transition-colors"
                              onClick={() => void monthlyManualTasksApi.setStatus(t.id, isDone ? 'todo' : 'done')}
                            >
                              {isDone
                                ? <CheckSquare size={14} className="text-status-success" />
                                : <Square size={14} className="text-muted-foreground" />}
                            </button>}
                            <div className="flex-1 min-w-0">
                              {t.assignee_employee_id ? (
                                <a className="font-medium text-primary hover:underline" href={`/tasks?task=${encodeURIComponent(t.id)}`}>{t.title}</a>
                              ) : <span className={cn(isDone ? 'text-muted-foreground line-through' : 'text-foreground')}>
                                {t.title}
                              </span>}
                              {t.description && (
                                <p className="typo-descriptor text-[13px] text-muted-foreground mt-1 whitespace-pre-line">
                                  {t.description}
                                </p>
                              )}
                              <div className="typo-descriptor text-[12px] text-muted-foreground mt-0.5 flex items-center gap-2 flex-wrap">

                                {t.assignee_name && <span>{t.assignee_name}</span>}
                                {t.deadline && (
                                  <span className="inline-flex items-center gap-0.5">
                                    <CalendarDays size={11} />
                                    {new Date(t.deadline).toLocaleDateString('ru-RU')}
                                  </span>
                                )}
                                {t.priority === 'critical' && !isDone && (
                                  <span className="inline-flex items-center gap-0.5 text-status-error font-medium">
                                    <AlertTriangle size={11} /> {MONTHLY_PRIORITY_LABEL.critical}
                                  </span>
                                )}
                                {t.priority !== 'critical' && <span>{MONTHLY_PRIORITY_LABEL[t.priority]}</span>}
                              </div>
                            </div>
                            <Badge variant={isDone ? 'secondary' : 'outline'} className="shrink-0">
                              {t.assignee_employee_id ? TASK_STATUS_LABEL[t.status] : t.assignee_role}
                            </Badge>
                            {canManage && !t.assignee_employee_id && (
                              <button
                                className="shrink-0 text-muted-foreground hover:text-destructive"
                                onClick={() => void monthlyManualTasksApi.remove(t.id)}
                                title="Удалить задачу"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        );
                      })}
                      {customTasks.length === 0 && (
                        <div className="text-sm text-muted-foreground py-3">Задач не поставлено</div>
                      )}
                    </div>
                  </div>

                  {canManage && NEXT_STATUS[project.status] && (
                    <Button className="w-full mt-4 gap-2" onClick={moveNext}>
                      Дальше: {MONTHLY_COLUMNS.find((c) => c.key === NEXT_STATUS[project.status])?.title}
                      <ArrowRight size={16} />
                    </Button>
                  )}
                  {canManage && PREV_STATUS[project.status] && (
                    <Button
                      variant="ghost"
                      className="w-full mt-2 gap-2 text-muted-foreground"
                      onClick={() => setReturnOpen(true)}
                    >
                      <ArrowLeft size={14} />
                      Вернуть в «{statusLabel(PREV_STATUS[project.status]!)}»
                    </Button>
                  )}
                </section>

                {/* Этап «Подписание договора»: подтверждение подписания */}
                {project.status === 'draft' && (
                  <section className="rounded-lg border border-border bg-card p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="typo-section-label flex items-center gap-1.5">
                        <FileSignature size={14} /> Подписание договора
                      </h4>
                      {signed ? (
                        <span className="status-chip bg-status-success/10 text-status-success">Подписан</span>
                      ) : (
                        <span className="status-chip bg-secondary text-secondary-foreground">Не подтверждён</span>
                      )}
                    </div>

                    <ProjectAttachSlot
                      project={project}
                      label="Подписанный договор"
                      docType="contract"
                      accept="application/pdf,image/*,.doc,.docx"
                      hint="Скан или PDF с подписями обеих сторон"
                      disabled={!canManage}
                    />

                    {canManage && (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant={signed ? 'outline' : 'default'}
                          className="gap-1.5"
                          onClick={() => {
                            manualCtl.toggle('sign-contract');
                            void monthlyApi.log(
                              project.id,
                              signed ? 'Отметка о подписании договора снята' : 'Подписание договора подтверждено',
                              userName,
                            ).then(bumpHistory);
                            toast.success(signed ? 'Отметка снята' : 'Подписание подтверждено');
                          }}
                        >
                          <CheckSquare size={14} />
                          {signed ? 'Снять подтверждение' : 'Подтвердить подписание'}
                        </Button>
                      </div>
                    )}
                  </section>
                )}


                {/* Этап «Формирование КП»: версии КП и согласование с заказчиком */}
                {project.status === 'cp' && (
                  <>
                    {project.cp?.source_project_id && (
                      <div className="rounded-lg border border-border bg-muted/40 p-3 typo-text flex items-center gap-2">
                        <FileText size={14} className="text-muted-foreground" />
                        <span>
                          КП сформировано из проекта
                          {project.cp.source_project_title ? ` «${project.cp.source_project_title}»` : ''} (постгарантийные продажи)
                        </span>
                      </div>
                    )}
                    <MonthlyCPVersionsCard project={project} canManage={canManage} onEditCP={() => setCpEdit(true)} />
                    <MonthlyCPOutcomeCard project={project} canManage={canManage} />
                  </>
                )}

                {/* Этап «Формирование договора»: генерация договора на ТО */}
                {project.status === 'contract_draft' && (
                  <section className="rounded-lg border border-border bg-card p-4">
                    <h4 className="typo-section-label mb-2 flex items-center gap-1.5">
                      <FileText size={14} /> Договор на ежемесячные услуги
                    </h4>
                    <p className="typo-descriptor mb-3">
                      Формируется на бланке ООО «Р-3 ГРУП» по согласованному КП. PDF сохраняется в документы проекта.
                    </p>
                    {canManage ? (
                      <Button className="gap-2" onClick={() => setContractOpen(true)}>
                        <FileText size={14} /> Сформировать договор
                      </Button>
                    ) : (
                      <div className="typo-descriptor">Нет прав на формирование договора</div>
                    )}
                    {project.documents.some((d) => d.type === 'contract') && (
                      <div className="typo-descriptor mt-2 text-emerald-700">
                        Договор уже прикреплён — см. вкладку «Документы»
                      </div>
                    )}
                  </section>
                )}


                {/* Начало работ и далее: ответственный инженер + анкета выезда */}
                {ENGINEER_STAGES.includes(project.status) && (
                  <>
                    <section className="rounded-lg border border-border bg-card p-4">
                      <h4 className="typo-section-label mb-3 flex items-center gap-1.5">
                        <HardHat size={14} /> Ответственный инженер
                      </h4>
                      {canManage ? (
                        <Select
                          value={project.engineer_id ?? ''}
                          onValueChange={(val) => {
                            const emp = engineers.find((e) => e.id === val);
                            monthlyApi.update(project.id, {
                              engineer_id: val,
                              engineer_name: emp?.name,
                            });
                            void monthlyApi.log(
                              project.id,
                              `Назначен ответственный инженер: ${emp?.name ?? val}`,
                              userName,
                            ).then(bumpHistory);
                            toast.success(`Назначен инженер: ${emp?.name ?? ''}`);
                          }}
                        >
                          <SelectTrigger className="h-9">
                            <SelectValue placeholder="Выберите инженера" />
                          </SelectTrigger>
                          <SelectContent>
                            {engineers.map((e) => (
                              <SelectItem key={e.id} value={e.id}>
                                {e.name}{e.email ? ` (${e.email})` : ''}
                              </SelectItem>
                            ))}
                            {engineers.length === 0 && (
                              <SelectItem value="none" disabled>Нет доступных инженеров</SelectItem>
                            )}
                          </SelectContent>
                        </Select>
                      ) : (
                        <div className="typo-text">
                          {project.engineer_name ?? <span className="text-muted-foreground italic">Не назначен</span>}
                        </div>
                      )}
                    </section>

                    <section className="rounded-lg border border-border bg-card p-4 space-y-2">
                      <h4 className="typo-section-label mb-1">Материалы первого месяца</h4>
                      <p className="typo-descriptor mb-2">
                        Файлы могут прикрепить и сотрудники — через свои задачи в разделе «Задачи».
                      </p>
                      <ProjectAttachSlot
                        project={project}
                        label="Анкета выезда (таблица)"
                        docType="survey_form"
                        accept=".xls,.xlsx,.csv,application/pdf"
                        hint="XLS / XLSX / CSV — прикрепляется инженером после выезда"
                        disabled={!canManage && !isEngineer}
                      />
                      <ProjectAttachSlot
                        project={project}
                        label="Фотофиксация оборудования"
                        docType="ws_photo"
                        accept="image/*,application/pdf"
                        hint="Фото шкафов, приборов, колодцев при первичном осмотре"
                        disabled={!canManage && !isEngineer}
                      />
                      <ProjectAttachSlot
                        project={project}
                        label="Журнал ТО"
                        docType="ws_journal"
                        accept="image/*,application/pdf"
                        hint="Скан или фото журнала, подписанного заказчиком"
                        disabled={!canManage && !isEngineer}
                      />
                      <ProjectAttachSlot
                        project={project}
                        label="Схема подключения и IP-адреса"
                        docType="ws_scheme"
                        hint="Схема / таблица адресов после настройки каналов"
                        disabled={!canManage && !isEngineer}
                      />
                      <ProjectAttachSlot
                        project={project}
                        label="Протоколы испытаний и ПНР"
                        docType="ws_protocol"
                        hint="Выгрузки приборов, протоколы измерений"
                        disabled={!canManage && !isEngineer}
                      />
                    </section>

                  </>
                )}

                {/* Engineer quick action */}
                {isEngineer && openCycle && !project.is_channel_only && (
                  <section className="rounded-lg border border-border bg-card p-4">
                    <h4 className="typo-section-label mb-3">Отчётность инженера</h4>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        openCycle.is_first && !project.primary_survey
                          ? setFullSurvey(project)
                          : setShortSurvey({ p: project, c: openCycle })
                      }
                    >
                      {openCycle.is_first && !project.primary_survey ? 'Первичная анкета' : 'Отчёт по циклу'}
                    </Button>
                  </section>
                )}

                {/* Состояние договора: приостановка / расторжение */}
                <MonthlyLifecycleCard project={project} canManage={canManage} userName={userName} />

                {/* Связь с паспортом объекта */}
                <ObjectPassportLinkCard
                  link={{
                    objectIds: [project.object_id, ...project.addresses.map((a) => a.object_id)],
                    addresses: project.addresses.map((a) => a.address),
                    clientInn: project.client_inn,
                  }}
                  emptyHint="Объект не привязан. Укажите объект в адресах договора."
                />



                {/* Force majeure toggle */}
                {canManage && (
                  <div className="pt-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-muted-foreground"
                      onClick={() => {
                        monthlyApi.toggleForceMajeure(project.id);
                        void monthlyApi.log(
                          project.id,
                          project.force_majeure ? 'Форс-мажор снят' : 'Объявлен форс-мажор',
                          userName,
                        ).then(bumpHistory);
                      }}
                    >
                      <AlertTriangle size={14} className="mr-1" />
                      {project.force_majeure ? 'Снять форс-мажор' : 'Форс-мажор'}
                    </Button>
                  </div>
                )}
              </TabsContent>


              {/* CYCLES */}
              <TabsContent value="cycles" className="mt-0">
                <MonthlyCycleTab project={project} canManage={canManage} isEngineer={isEngineer} />
              </TabsContent>



              {/* DOCUMENTS */}
              <TabsContent value="documents" className="mt-0 space-y-3">
                {/* КП: сохранённое состояние конструктора — можно вернуться к редактированию */}
                {canManage && (
                  <div className="flex items-center justify-between rounded-md border border-border p-2.5 text-[14px]">
                    <div className="min-w-0">
                      <div className="font-medium">Коммерческое предложение</div>
                      <div className="text-[11px] text-muted-foreground">
                        {project.cp?.generated_at
                          ? `Сформировано ${new Date(project.cp.generated_at).toLocaleDateString('ru-RU')}`
                          : 'Ещё не сформировано'}
                        {project.cp?.monthly_total ? ` · ${new Intl.NumberFormat('ru-RU').format(project.cp.monthly_total)} ₽/мес` : ''}
                        {project.cp?.copies && project.cp.copies > 1 ? ` · ${project.cp.copies} экз.` : ''}
                      </div>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setCpEdit(true)}>
                      {project.cp?.generated_at ? 'Редактировать КП' : 'Сформировать КП'}
                    </Button>
                  </div>
                )}

                {/* Legacy in-memory documents (акты/счета, сгенерированные шедулером) + локальные загрузки */}
                {project.documents.map((d) => {
                  const isUpload = d.type === 'upload' || d.type === 'cp' || !!d.data_url;
                  const url = d.data_url || d.file_url;
                  const isCP = d.type === 'cp' || d.category === 'cp';
                  const sizeKb = d.size ? Math.max(1, Math.round(d.size / 1024)) : undefined;
                  return (
                    <div
                      key={d.id}
                      className="group flex items-center gap-2 rounded-md border border-border p-2.5 text-[14px] hover:bg-accent/40 transition-colors"
                    >
                      <div className="shrink-0 flex items-center justify-center w-9 h-9 rounded-lg bg-primary/10 text-primary">
                        <FileText size={16} />
                      </div>
                      <div className="flex-1 min-w-0">
                        {isCP && canManage ? (
                          <button
                            type="button"
                            onClick={() => setCpEdit(true)}
                            className="truncate text-left hover:underline w-full"
                            title="Открыть конструктор КП"
                          >
                            {d.name}
                          </button>
                        ) : (
                          <div className="truncate" title={d.name}>{d.name}</div>
                        )}

                        <div className="text-[11px] text-muted-foreground">
                          {isCP && <span className="mr-1 text-primary">КП · </span>}
                          {sizeKb ? `${sizeKb} KB · ` : ''}
                          {new Date(d.generated_at).toLocaleDateString('ru-RU')}
                        </div>
                      </div>
                      {isUpload && (
                        <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                          {url && (
                            <>
                              <a href={url} target="_blank" rel="noopener noreferrer"
                                className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground"
                                title="Открыть в новой вкладке">
                                <ExternalLink size={14} />
                              </a>
                              <a href={url} download={d.name}
                                className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground"
                                title="Скачать">
                                <Download size={14} />
                              </a>
                            </>
                          )}
                          {canManage && (
                            <button
                              onClick={async () => {
                                try {
                                  await monthlyFilesApi.remove(project.id, d.id);
                                  toast.success('Файл удалён');
                                } catch {
                                  toast.error('Не удалось удалить файл');
                                }
                              }}
                              className="p-1.5 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive"
                              title="Удалить"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {project.documents.length === 0 && (
                  <div className="text-sm text-muted-foreground text-center py-6">Документов пока нет</div>
                )}


                {canManage && (
                  <div>
                    <input
                      ref={uploadInputRef}
                      type="file"
                      multiple
                      className="hidden"
                      onChange={async (e) => {
                        const list = e.target.files;
                        if (!list || list.length === 0) return;
                        setUploading(true);
                        let ok = 0;
                        for (const file of Array.from(list)) {
                          try {
                            await monthlyFilesApi.upload(project.id, null, 'upload', file);
                            ok++;
                          } catch (err) {
                            console.warn('upload failed', err);
                            toast.error(`Не удалось загрузить «${file.name}»`);
                          }
                        }
                        setUploading(false);
                        e.target.value = '';
                        if (ok > 0) {
                          toast.success(ok === 1 ? 'Файл загружен' : `Загружено файлов: ${ok}`);
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => uploadInputRef.current?.click()}
                      disabled={uploading}
                      className="w-full flex flex-col items-center justify-center gap-1.5 p-5 rounded-lg border-2 border-dashed border-border hover:border-primary/40 hover:bg-accent/40 transition-colors disabled:opacity-60"
                    >
                      {uploading ? (
                        <Loader2 size={18} className="text-muted-foreground animate-spin" />
                      ) : (
                        <Upload size={18} className="text-muted-foreground" />
                      )}
                      <span className="typo-text font-medium">Загрузить документ</span>
                      <span className="typo-descriptor">Договор, скан, акт и т. д.</span>
                    </button>
                  </div>
                )}
              </TabsContent>


              {/* SERVICES / addresses / requisites */}
              <TabsContent value="services" className="mt-0 space-y-4">
                <section>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="typo-section-label">Услуги</h4>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(SERVICE_LABELS) as (keyof MonthlyProject['services'])[])
                      .filter((k) => project.services[k])
                      .map((k) => (
                        <Badge key={k} variant="secondary">{SERVICE_LABELS[k]}</Badge>
                      ))}
                    {project.no_channels_provided && <Badge variant="outline">Каналы не предоставляем</Badge>}
                    {project.is_channel_only && <Badge variant="outline">Только каналы</Badge>}
                  </div>
                </section>

                <section>
                  <h4 className="typo-section-label mb-2">Адреса объектов</h4>
                  <div className="space-y-1.5">
                    {project.addresses.map((a) => (
                      <div key={a.id} className="flex items-start justify-between gap-3 rounded-md border border-border p-2 text-[14px]">
                        <span className="min-w-0 truncate">{a.address}</span>
                        {a.object_type && <span className="text-xs text-muted-foreground shrink-0">{a.object_type}</span>}
                      </div>
                    ))}
                  </div>
                </section>

                {project.questionnaire_data && (
                  <section>
                    <h4 className="typo-section-label mb-2">Данные из анкеты</h4>
                    <QuestionnaireSummary
                      qd={project.questionnaire_data}
                      sites={project.sites}
                    />
                  </section>
                )}

                <section>
                  <h4 className="typo-section-label mb-2">Тариф и периодичность</h4>
                  <MonthlyTariffCard project={project} canManage={canManage} userName={userName} />
                </section>

                <section>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="typo-section-label">Сроки и оплата</h4>
                    {canManage && !editing && (
                      <Button size="sm" variant="outline" onClick={startEdit}>Редактировать</Button>
                    )}
                  </div>
                  {!editing ? (
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[14px]">
                      <FieldRow label="Начало" value={project.contract_start_date} />
                      <FieldRow label="Окончание" value={project.contract_end_date} />
                      <FieldRow label="День закрытия" value={formatBillingDay(project.billing_day)} />
                      <FieldRow label="Дедлайн оплаты" value={`${project.payment_deadline_days} дн.`} />
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 text-[14px]">
                      <Field label="Начало"><Input type="date" value={draft.contract_start_date ?? ''} onChange={(e) => setDraft({ ...draft, contract_start_date: e.target.value })} /></Field>
                      <Field label="Окончание"><Input type="date" value={draft.contract_end_date ?? ''} onChange={(e) => setDraft({ ...draft, contract_end_date: e.target.value })} /></Field>
                      <Field label="День закрытия"><BillingDaySelect value={draft.billing_day ?? 30} onChange={(v) => setDraft({ ...draft, billing_day: v })} className="w-full" /></Field>
                      <Field label="Дедлайн оплаты, дней"><Input type="number" min={1} value={draft.payment_deadline_days ?? 10} onChange={(e) => setDraft({ ...draft, payment_deadline_days: Number(e.target.value) || 10 })} /></Field>
                    </div>
                  )}
                </section>


                <section>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="typo-section-label">Заказчик и реквизиты</h4>
                  </div>
                  {!editing ? (
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[14px]">
                      <FieldRow label="Название" value={project.client_name} />
                      <FieldRow label="ИНН" value={project.client_inn} />
                      <FieldRow label="Email" value={project.client_email} />
                      <FieldRow label="Телефон" value={project.client_phone} />
                      <FieldRow label="БИК" value={project.client_bik} />
                      <FieldRow label="Расчётный счёт" value={project.client_account} />
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 text-[14px]">
                      <Field label="Название" full><Input value={draft.title ?? ''} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></Field>
                      <Field label="Заказчик"><Input value={draft.client_name ?? ''} onChange={(e) => setDraft({ ...draft, client_name: e.target.value })} /></Field>
                      <Field label="ИНН"><Input value={draft.client_inn ?? ''} onChange={(e) => setDraft({ ...draft, client_inn: e.target.value })} /></Field>
                      <Field label="Email"><Input value={draft.client_email ?? ''} onChange={(e) => setDraft({ ...draft, client_email: e.target.value })} /></Field>
                      <Field label="Телефон"><Input value={draft.client_phone ?? ''} onChange={(e) => setDraft({ ...draft, client_phone: e.target.value })} /></Field>
                      <Field label="БИК"><Input value={draft.client_bik ?? ''} onChange={(e) => setDraft({ ...draft, client_bik: e.target.value })} /></Field>
                      <Field label="Расчётный счёт"><Input value={draft.client_account ?? ''} onChange={(e) => setDraft({ ...draft, client_account: e.target.value })} /></Field>
                    </div>
                  )}
                </section>

                <section>
                  <h4 className="typo-section-label mb-2">Заметки</h4>
                  {!editing ? (
                    <div className="text-[14px] text-muted-foreground whitespace-pre-wrap min-h-[20px]">
                      {project.notes || '—'}
                    </div>
                  ) : (
                    <Textarea rows={3} value={draft.notes ?? ''} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
                  )}
                </section>

                {editing && (
                  <div className="flex justify-end gap-2 pt-1">
                    <Button variant="outline" onClick={() => setEditing(false)}>Отмена</Button>
                    <Button onClick={saveEdit}>Сохранить</Button>
                  </div>
                )}
              </TabsContent>

              {/* HISTORY — аудит действий по договору ТО */}
              <TabsContent value="history" className="mt-0">
                <MonthlyHistoryTab projectId={project.id} refreshKey={historyTick} />
              </TabsContent>

              {/* Comments — namespaced with a large offset so monthly project IDs don't collide with regular project IDs on the shared comment table */}
              <div className="mt-6 pt-4 border-t border-border">
                <EntityComments entityType="monthly_project" entityId={project.id} readOnly={!canManage && !isEngineer} />
              </div>
            </div>
          </Tabs>

          {/* Footer actions */}
          {canManage && (
            <div className="px-5 py-4 border-t border-border shrink-0 flex flex-wrap gap-2">
              {project.status !== 'completed' && project.status !== 'archived' && !['cp', 'contract_draft', 'draft'].includes(project.status) && !showCloseForm && (
                <Button variant="outline" size="sm" onClick={() => {
                  monthlyApi.update(project.id, { status: 'completed' });
                  toast.success('Проект завершён');
                }}>
                  Завершить
                </Button>
              )}
              <div className="flex-1" />
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => {
                  if (confirm('Удалить проект?')) {
                    monthlyApi.remove(project.id);
                    onOpenChange(false);
                  }
                }}
              >
                <Trash2 size={14} className="mr-1" /> Удалить
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={returnOpen} onOpenChange={setReturnOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="typo-h3">
              Вернуть в «{statusLabel(PREV_STATUS[project.status] ?? project.status)}»
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label className="typo-descriptor">Причина возврата</Label>
            <Textarea
              rows={3}
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Например: заказчик просит изменить условия договора"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReturnOpen(false)}>Отмена</Button>
            <Button onClick={movePrev}>Вернуть этап</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <TaskCreateDialog
        open={taskDialogOpen}
        onOpenChange={setTaskDialogOpen}
        contextTitle={project.title}
        defaultStage={project.status}
        stageOptions={MONTHLY_COLUMNS.map((c) => ({ value: c.key, label: c.title }))}
        onSubmit={async (p) => {
          await monthlyManualTasksApi.create({
            monthly_project_id: project.id,
            stage: p.stage,
            title: p.title,
            description: p.description,
            assignee_role: p.assignee_role,
            assignee_name: p.assignee_name,
            priority: p.priority,
            deadline: p.deadline,
            created_by: p.created_by,
          });
        }}
      />


      <ContractModal
        open={contractOpen}
        onOpenChange={setContractOpen}
        titleText="Договор на ежемесячные услуги — ООО «Р-3 ГРУП»"
        generationScope={`monthly-project:${project.id}`}
        prefill={{
          number: String(project.request_number || ''),
          object_name: project.title || '',
          object_address: project.addresses?.[0]?.address || '',
          objects: (project.addresses ?? []).map((site, index) => ({
            number: String(index + 1),
            name: project.title || '',
            address: site.address,
          })),
          customer: {
            name: project.client_name || '',
            inn: project.client_inn || '',
            address: project.addresses?.[0]?.address || '',
            phone: project.client_phone || '',
            email: project.client_email || '',
            account: project.client_account || '',
            bik: project.client_bik || '',
          },
          estimate: [
            {
              id: 'monthly-1',
              name: 'Техническое обслуживание и услуги связи (в месяц)',
              unit: 'мес.',
              qty: 1,
              price: Number(project.monthly_amount) || 0,
            },
          ],
        }}
        onGenerated={async (files, requestId, requestFingerprint) => {
          await monthlyFilesApi.uploadContractPair(project.id, files, requestId, requestFingerprint);
        }}
      />

      {cpEdit && (
        <MonthlyCPModal
          open
          onOpenChange={(v) => { if (!v) setCpEdit(false); }}
          requestNumber={project.request_number}
          title={project.title}
          client={{
            name: project.client_name,
            inn: project.client_inn,
            phone: project.client_phone,
            email: project.client_email,
          }}
          addresses={project.addresses}
          questionnaire={project.questionnaire_data}
          sites={project.sites}
          monthlyAmount={project.monthly_amount}
          initialState={project.cp}
          submitLabel="Переформировать КП"
          onSubmit={async (state, pdfs) => {
            try {
              await monthlyApi.update(project.id, {
                cp: withNewCPVersion(project.cp, state, pdfs.map((p) => p.fileName)),
                monthly_amount: Number(state.monthly_total ?? project.monthly_amount) || 0,
              });
              for (const { blob, fileName } of pdfs) {
                const file = new File([blob], fileName, { type: 'application/pdf' });
                await monthlyFilesApi.upload(project.id, null, 'cp', file);
              }
              toast.success('Новая версия КП сформирована');
              setCpEdit(false);
            } catch (e) {
              console.warn('CP update failed', e);
              toast.error('Не удалось сохранить КП');
            }
          }}
        />
      )}


      {shortSurvey && (
        <EngineerShortSurveyModal
          open
          onOpenChange={(v) => !v && setShortSurvey(null)}
          project={shortSurvey.p}
          cycle={shortSurvey.c}
        />
      )}
      {fullSurvey && (
        <EngineerFullSurveyModal
          open
          onOpenChange={(v) => !v && setFullSurvey(null)}
          project={fullSurvey}
        />
      )}
    </>
  );
}

function FieldRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span>{value || '—'}</span>
    </div>
  );
}

function Field({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (
    <div className={cn('space-y-1', full && 'col-span-2')}>
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Questionnaire summary (Услуги tab)
// ─────────────────────────────────────────────────────────
const OBJECT_STATUS_LABELS: Record<string, string> = {
  new: 'Новый объект',
  existing: 'Действующий объект',
  reconstruction: 'Реконструкция',
};
const RSPI_STATE_LABELS: Record<string, string> = {
  own_channel: 'Свой канал',
  our_channel: 'Наш канал',
  other: 'Другое',
};
const PROJECT_WORK_TYPE_LABELS: Record<string, string> = {
  to_bao: 'ТО БАО',
  to_ktso: 'ТО КТСО',
  to_rspi: 'ТО РСПИ',
  kanal_1_bao: 'Канал 1 (БАО)',
  kanal_2_bao: 'Канал 2 (БАО)',
  kanal_tandem: 'Канал Тандем',
  montazh_bao_kanal_3: 'Монтаж БАО + Канал 3',
  otdelnaya_postavka: 'Отдельная поставка',
  other: 'Другое',
};

function QuestionnaireSummary({
  qd,
  sites,
}: {
  qd: import('@/types/project').QuestionnaireData;
  sites?: import('@/types/project').ProjectSite[];
}) {
  const checks: Array<[string, boolean]> = [
    ['ТУ/ТТ', qd.has_tu_tt],
    ['Проект РСО/ОСПИ', qd.has_project_rso_ospi],
    ['Проект пож. безопасности', qd.has_fire_safety_project],
    ['Речевое оповещение', qd.has_voice_alert_system],
    ['ПС (пож. сигнализация)', qd.has_fire_alarm_sps],
    ['РСПИ 1 канал', qd.has_rspi_one_channel],
  ];
  const sitesData = qd.sites_data && qd.sites_data.length > 0 ? qd.sites_data : undefined;

  return (
    <div className="space-y-3 rounded-md border border-border p-3 text-[14px]">
      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        <FieldRow label="Организация" value={qd.full_name} />
        <FieldRow label="ИНН" value={qd.inn} />
        <FieldRow label="Email" value={qd.contact_email} />
        <FieldRow label="Телефон" value={qd.contact_phone} />
        {qd.contact_messengers && (
          <FieldRow label="Мессенджеры" value={qd.contact_messengers} />
        )}
      </div>

      {sitesData ? (
        <div className="space-y-1.5">
          <div className="text-xs text-muted-foreground">Объекты (по анкете)</div>
          {sitesData.map((s, i) => {
            const site = sites?.find((x) => x.id === s.site_id);
            return (
              <div key={s.site_id} className="rounded-md border border-border p-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="typo-text truncate">
                    {s.object_name || site?.address || `Объект #${i + 1}`}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {OBJECT_STATUS_LABELS[s.object_status] || s.object_status || '—'}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  План БТИ: {s.bti_plan_uploaded ? 'загружен' : 'нет'}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <FieldRow label="Объект" value={qd.object_name} />
          <FieldRow label="Адрес" value={qd.object_address} />
          <FieldRow label="Статус объекта" value={OBJECT_STATUS_LABELS[qd.object_status] || qd.object_status} />
          <FieldRow label="План БТИ" value={qd.bti_plan_uploaded ? 'загружен' : 'нет'} />
        </div>
      )}

      <div>
        <div className="text-xs text-muted-foreground mb-1">Технические характеристики</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1">
          {checks.map(([label, val]) => (
            <div key={label} className="flex items-center gap-2 text-[13px]">
              <span className={cn('inline-block w-2 h-2 rounded-full', val ? 'bg-emerald-500' : 'bg-muted-foreground/30')} />
              <span className={val ? '' : 'text-muted-foreground'}>{label}</span>
            </div>
          ))}
          {qd.rspi_state && (
            <FieldRow label="Состояние РСПИ" value={RSPI_STATE_LABELS[qd.rspi_state] || qd.rspi_state} />
          )}
        </div>
      </div>

      {qd.project_types && qd.project_types.length > 0 && (
        <div>
          <div className="text-xs text-muted-foreground mb-1">Типы работ</div>
          <div className="flex flex-wrap gap-1.5">
            {qd.project_types.map((t) => (
              <Badge key={t} variant="secondary">{PROJECT_WORK_TYPE_LABELS[t] || t}</Badge>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        <FieldRow label="Нужен выезд" value={qd.needs_survey ? 'да' : 'нет'} />
        {qd.survey_stage && <FieldRow label="Этап выезда" value={qd.survey_stage} />}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// КП: версии и согласование (аналог этапа «Согласование КП» в проектах)
// ─────────────────────────────────────────────────────────

/** Добавляет новую версию КП к состоянию конструктора (не перетирая предыдущие). */
export function withNewCPVersion(
  prev: MonthlyCPState | undefined,
  next: MonthlyCPState,
  fileNames: string[] = [],
  extra?: Partial<MonthlyCPState>,
): MonthlyCPState {
  const versions = prev?.versions ?? [];
  const version: MonthlyCPVersion = {
    id: `mcpv_${Date.now()}`,
    version: versions.length + 1,
    created_at: new Date().toISOString(),
    monthly_total: next.monthly_total,
    onetime_total: next.onetime_total,
    files: fileNames,
  };
  return {
    ...prev,
    ...next,
    generated_at: next.generated_at ?? new Date().toISOString(),
    versions: [...versions, version],
    outcome: prev?.outcome && prev.outcome !== 'pending' ? 'pending' : (prev?.outcome ?? 'pending'),
    outcome_history: prev?.outcome_history ?? [],
    ...extra,
  };
}

const rub = (v?: number) => (v ? `${new Intl.NumberFormat('ru-RU').format(v)} ₽` : '—');

function MonthlyCPVersionsCard({
  project, canManage, onEditCP,
}: { project: MonthlyProject; canManage: boolean; onEditCP: () => void }) {
  const versions = project.cp?.versions ?? [];
  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="typo-section-label">Версии КП</h4>
        <div className="flex items-center gap-2">
          <Badge variant="outline">{versions.length ? `${versions.length} верс.` : 'нет версий'}</Badge>
          {canManage && (
            <Button size="sm" variant="outline" onClick={onEditCP}>
              {versions.length ? 'Новая версия КП' : 'Сформировать КП'}
            </Button>
          )}
        </div>
      </div>

      {versions.length === 0 ? (
        <p className="typo-descriptor text-muted-foreground">КП ещё не формировалось</p>
      ) : (
        <div className="space-y-2">
          {[...versions].reverse().map((v) => (
            <div key={v.id} className="rounded-lg border border-border p-2.5">
              <div className="flex items-center gap-2">
                <Badge variant="secondary">v{v.version}</Badge>
                <span className="typo-text flex-1 min-w-0 truncate">
                  {rub(v.monthly_total)}/мес{v.onetime_total ? ` · разово ${rub(v.onetime_total)}` : ''}
                </span>
                <span className="typo-descriptor text-muted-foreground">
                  {new Date(v.created_at).toLocaleDateString('ru-RU')}
                </span>
              </div>
              {v.files.length > 0 && (
                <div className="typo-descriptor text-muted-foreground mt-1 truncate">
                  {v.files.join(', ')}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function MonthlyCPOutcomeCard({ project, canManage }: { project: MonthlyProject; canManage: boolean }) {
  const cp = project.cp;
  const outcome: CPApprovalOutcome = cp?.outcome ?? 'pending';
  const [reason, setReason] = useState(cp?.outcome_reason ?? '');
  const history = cp?.outcome_history ?? [];
  const versions = cp?.versions ?? [];

  const setOutcome = async (next: CPApprovalOutcome) => {
    if ((next === 'revision' || next === 'rejected') && !reason.trim()) {
      toast.error('Укажите причину доработки/отказа');
      return;
    }
    const at = new Date().toISOString();
    const entry: MonthlyCPOutcomeEntry = {
      id: `mcpo_${Date.now()}`,
      outcome: next,
      reason: reason.trim() || undefined,
      cp_version: versions.length || undefined,
      created_at: at,
    };
    try {
      await monthlyApi.update(project.id, {
        cp: {
          ...(cp ?? {}),
          outcome: next,
          outcome_reason: reason.trim() || undefined,
          outcome_at: at,
          outcome_history: [...history, entry],
        },
      });
      toast.success(`Итог согласования: ${CP_OUTCOME_LABELS[next]}`);
    } catch {
      toast.error('Не удалось сохранить итог согласования');
    }
  };

  const chipClass = (o: CPApprovalOutcome) =>
    o === 'approved' ? 'bg-status-success-bg text-status-success border-status-success/20'
      : o === 'rejected' ? 'bg-status-error-bg text-status-error border-status-error/20'
        : o === 'revision' ? 'bg-status-warning-bg text-status-warning border-status-warning/20'
          : 'bg-muted text-muted-foreground border-border';

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="typo-section-label">Согласование КП с заказчиком</h4>
        <Badge variant="outline" className={chipClass(outcome)}>{CP_OUTCOME_LABELS[outcome]}</Badge>
      </div>

      {canManage && (
        <>
          <Textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Причина доработки / отказа, договорённости с заказчиком"
          />
          <div className="flex flex-wrap gap-2 mt-2">
            <Button size="sm" disabled={!versions.length} onClick={() => setOutcome('approved')}>Согласовано</Button>
            <Button size="sm" variant="outline" onClick={() => setOutcome('revision')}>На доработку</Button>
            <Button size="sm" variant="outline" className="text-destructive" onClick={() => setOutcome('rejected')}>Отказ</Button>
          </div>
          {!versions.length && (
            <p className="typo-descriptor text-muted-foreground mt-2">
              Сначала сформируйте КП — затем можно фиксировать согласование.
            </p>
          )}
        </>
      )}

      {cp?.outcome_at && (
        <p className="typo-descriptor text-muted-foreground mt-2">
          Зафиксировано {new Date(cp.outcome_at).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })}
        </p>
      )}

      {history.length > 0 && (
        <div className="mt-3 space-y-1.5 border-t border-border pt-3">
          <div className="typo-descriptor text-muted-foreground">История решений</div>
          {[...history].reverse().map((h) => (
            <div key={h.id} className="flex items-start gap-2">
              <Badge variant="outline" className={cn('shrink-0', chipClass(h.outcome))}>
                {CP_OUTCOME_LABELS[h.outcome]}
              </Badge>
              <div className="min-w-0 flex-1">
                <div className="typo-descriptor text-muted-foreground">
                  {new Date(h.created_at).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })}
                  {h.cp_version ? ` · v${h.cp_version}` : ''}
                </div>
                {h.reason && <div className="typo-text">{h.reason}</div>}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
