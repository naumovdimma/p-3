// ProjectSheet component
import { useState, useCallback, useRef, useEffect } from 'react';
import { Project, ProjectPriority, KanbanColumn } from '@/types/project';
import { generateStageTasks, ProjectTask } from '@/types/project-tasks';
import { tasksApi } from '@/services/api-extended';
import { getTaskStatusOverrides } from '@/services/task-status-overrides';
import { COLUMN_LABELS } from '@/types/kanban-guards';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import { Briefcase, FolderOpen, Clock, Users, XCircle, Eye, MessageSquare } from 'lucide-react';
import { DeadlineEditor } from './DeadlineEditor';
import type { ProjectAccessMode } from '@/lib/permissions';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { WorkspaceTab } from './WorkspaceTab';
import { HistoryTab } from './HistoryTab';
import { DocumentsTab } from './DocumentsTab';
import { TeamTab } from './TeamTab';
import { ProjectComments, ProjectCommentsHandle } from './ProjectComments';
import { ProjectRequestClientInfo } from './ProjectRequestClientInfo';
import { QuestionnairePanel } from './QuestionnairePanel';

import { toast } from 'sonner';
import type { QuestionnaireData } from '@/types/project';
import { useRole } from '@/contexts/RoleContext';

interface ProjectSheetProps {
  project: Project | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onProjectUpdate?: (updates: Partial<Project>) => void | Promise<Project | void>;
  onMoveToColumn?: (projectId: string, column: KanbanColumn) => void;
  onCloseProject?: (projectId: string, reason: string) => void;
  scrollToComments?: boolean;
  onScrollToCommentsDone?: () => void;
  /** @deprecated используйте accessMode. Остаётся для обратной совместимости: readOnly === !== 'full'. */
  readOnly?: boolean;
  /** Управляет тем, что пользователь может делать в карточке. По умолчанию 'full'. */
  accessMode?: ProjectAccessMode;
}

const PROGRESS_STAGES: KanbanColumn[] = [
  'incoming', 'sales_quiz', 'cp_approval', 'supply',
  'installation', 'mounting', 'commissioning', 'handover_112', 'documents', 'maintenance',
];

function getProgress(project: Project, manualTasks: ProjectTask[], overrideTick: number): number {
  if (project.column === 'cancelled') return 0;
  const idx = PROGRESS_STAGES.indexOf(project.column);
  if (idx < 0) return 0;
  const total = PROGRESS_STAGES.length;
  void overrideTick;
  const overrides = getTaskStatusOverrides();
  const applyOv = (t: ProjectTask) => {
    const ov = overrides[t.id];
    return ov ? { ...t, status: ov } : t;
  };
  const auto = generateStageTasks(project).map(applyOv);
  const manualForStage = manualTasks.filter(t => t.stage === project.column).map(applyOv);
  const stageTasks = [...auto, ...manualForStage];
  const stageRatio = stageTasks.length > 0
    ? stageTasks.filter(t => t.status === 'done').length / stageTasks.length
    : 0;
  return Math.round(((idx + stageRatio) / total) * 100);
}

const priorityConfig: Record<ProjectPriority, { label: string; className: string }> = {
  low: { label: 'Низкий', className: 'bg-status-info-bg text-status-info' },
  medium: { label: 'Средний', className: 'bg-status-warning-bg text-status-warning' },
  high: { label: 'Высокий', className: 'bg-status-error-bg text-status-error' },
  critical: { label: 'Критический', className: 'bg-status-error-bg text-status-error' },
};

const NEXT_COLUMN: Partial<Record<KanbanColumn, KanbanColumn>> = {
  incoming: 'sales_quiz',
  sales_quiz: 'cp_approval',
  cp_approval: 'supply',
  supply: 'installation',
  installation: 'mounting',
  mounting: 'commissioning',
  commissioning: 'handover_112',
  handover_112: 'documents',
  documents: 'maintenance',
};

export function ProjectSheet({ project, open, onOpenChange, onProjectUpdate, onMoveToColumn, onCloseProject, scrollToComments, onScrollToCommentsDone, readOnly, accessMode }: ProjectSheetProps) {
  // Resolve effective access mode. Backward compat: readOnly=true → 'view'.
  const mode: ProjectAccessMode = accessMode ?? (readOnly ? 'view' : 'full');
  const canEdit = mode === 'full';
  const canContribute = mode !== 'view';
  const { role } = useRole();
  // Tech directors remain contribute-mode for the project card, but their
  // installer assignment control is an intentional write capability.
  const safeUpdate = canEdit || role === 'tech_director' ? onProjectUpdate : undefined;
  const commentsRef = useRef<ProjectCommentsHandle>(null);
  const [quizOpen, setQuizOpen] = useState(false);

  // Quiz panel must be available only on the sales_quiz stage.
  // Auto-close it whenever the project moves past that stage or sheet closes.
  useEffect(() => {
    if (!open || project?.column !== 'sales_quiz') {
      setQuizOpen(false);
    }
  }, [open, project?.column]);

  const [showCloseForm, setShowCloseForm] = useState(false);
  const [closeReason, setCloseReason] = useState('');
  const [manualTasks, setManualTasks] = useState<ProjectTask[]>([]);
  const [overrideTick, setOverrideTick] = useState(0);

  // Load manual tasks for the whole project to keep progress in sync with /tasks
  useEffect(() => {
    if (!open || !project?.id) return;
    let cancelled = false;
    const load = async () => {
      try {
        const backend = await tasksApi.getAll({ project_id: project.id });
        if (cancelled) return;
        const mapped: ProjectTask[] = (backend as any[]).map((t: any) => ({
          id: `manual-${t.id}`,
          project_id: String(t.project_id),
          project_title: project.title,
          title: t.title,
          assignee_role: t.assignee_role,
          status: t.status || 'todo',
          blocking: false,
          stage: t.stage,
          created_at: t.created_at,
          completion_type: 'manual' as const,
          source: 'manual' as const,
          priority: t.priority || 'medium',
          subtasks: [],
          created_by: t.created_by || '',
          deadline: t.deadline,
        }));
        setManualTasks(mapped);
      } catch (e) {
        console.warn('[ProjectSheet] Failed to load manual tasks', e);
      }
    };
    load();
    const handler = () => { setOverrideTick(t => t + 1); load(); };
    window.addEventListener('storage', handler);
    window.addEventListener('task-status-override-changed', handler);
    return () => {
      cancelled = true;
      window.removeEventListener('storage', handler);
      window.removeEventListener('task-status-override-changed', handler);
    };
  }, [open, project?.id, project?.title, project?.column]);

  // Scroll to comments when requested — retry until ref is mounted
  useEffect(() => {
    if (!scrollToComments || !open) return;
    let attempts = 0;
    const interval = setInterval(() => {
      attempts++;
      if (commentsRef.current) {
        commentsRef.current.scrollIntoView();
        onScrollToCommentsDone?.();
        clearInterval(interval);
      } else if (attempts > 15) {
        onScrollToCommentsDone?.();
        clearInterval(interval);
      }
    }, 200);
    return () => clearInterval(interval);
  }, [scrollToComments, open]);


  const handlePointerDownOutside = useCallback((e: Event) => {
    const target = e.target as HTMLElement;
    if (target?.closest?.('[data-questionnaire-panel]')) {
      e.preventDefault();
    }
  }, []);

  if (!project) return null;

  const progress = getProgress(project, manualTasks, overrideTick);
  const prio = priorityConfig[project.priority];

  const handlePriorityChange = (newPriority: ProjectPriority) => {
    safeUpdate?.({ priority: newPriority });
  };

  const handleQuizSubmit = (data: QuestionnaireData, sites: import('@/types/project').ProjectSite[]) => {
    const primaryAddress = sites[0]?.address || project.address;
    safeUpdate?.({
      sites,
      address: primaryAddress,
      sales: { ...project.sales, questionnaire_filled: true, questionnaire_data: data },
    });
    toast.success('Анкета сохранена');
  };

  // Документы и комментарии: contribute может, view — нет.
  const docsReadOnly = !canContribute;
  const commentsReadOnly = !canContribute;
  // Workspace и client info: только full может редактировать/двигать этап.
  const workspaceReadOnly = !canEdit;
  const clientInfoReadOnly = !canEdit;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-[640px] flex flex-col p-0 gap-0 overflow-visible" onPointerDownOutside={handlePointerDownOutside} onInteractOutside={handlePointerDownOutside}>
        {/* Quiz panel — открывается только для full-доступа */}
        <QuestionnairePanel
          open={canEdit && quizOpen && project.column === 'sales_quiz'}
          onClose={() => setQuizOpen(false)}
          onSubmit={handleQuizSubmit}
          initialData={project.sales.questionnaire_data}
          project={project}
        />


        <div className="px-5 pt-5 pb-3 border-b border-border shrink-0">
          <div className="flex items-start justify-between gap-3 mb-2">
            <div className="flex-1 min-w-0">
              <h2 className="typo-h3 truncate">
                {project.title}
              </h2>
              <p className="typo-descriptor mt-0.5 truncate">{project.address}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 mb-3">
            <span className="status-chip bg-secondary text-secondary-foreground">{COLUMN_LABELS[project.column]}</span>
            {!canEdit ? (
              <span className={cn('status-chip', prio.className)}>{prio.label}</span>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className={cn('status-chip cursor-pointer transition-colors hover:opacity-80', prio.className)}>
                    {prio.label}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-[140px]">
                  {(Object.entries(priorityConfig) as [ProjectPriority, typeof prio][]).map(([key, cfg]) => (
                    <DropdownMenuItem key={key} onClick={() => handlePriorityChange(key)} className="gap-2">
                      <span className={cn('status-chip', cfg.className)}>{cfg.label}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <span className="typo-descriptor ml-auto">{progress}%</span>
          </div>

          <Progress value={progress} className="h-1.5" />
        </div>

        {/* Access mode banner */}
        {!canEdit && (
          <div className="mx-5 mt-3 flex items-start gap-2 px-3 py-2 rounded-lg bg-muted/40 border border-border/60 typo-descriptor text-muted-foreground">
            {mode === 'view' ? <Eye size={14} className="mt-0.5 shrink-0" /> : <MessageSquare size={14} className="mt-0.5 shrink-0" />}
            <span>
              {mode === 'view'
                ? 'Режим просмотра. Действия в карточке недоступны.'
                : 'Режим участия: вы можете комментировать, прикреплять файлы и выполнять задачи. Перемещение этапов и редактирование полей доступно директору, заму, главному менеджеру и менеджеру объекта.'}
            </span>
          </div>
        )}

        {/* Deadline editor */}
        {canEdit && <DeadlineEditor project={project} onProjectUpdate={safeUpdate} />}

        {/* ── Tabs ── */}
        <Tabs defaultValue="workspace" className="flex-1 flex flex-col min-h-0">
          <div className="px-5 pt-3 pb-1 shrink-0">
            <TabsList className="w-full grid grid-cols-4 h-10">
              <TabsTrigger value="workspace" className="gap-1.5 py-2 text-xs sm:text-sm">
                <Briefcase size={14} /> <span className="hidden xs:inline">Рабочий стол</span><span className="xs:hidden">Стол</span>
              </TabsTrigger>
              <TabsTrigger value="history" className="gap-1.5 py-2 text-xs sm:text-sm">
                <Clock size={14} /> История
              </TabsTrigger>
              <TabsTrigger value="documents" className="gap-1.5 py-2 text-xs sm:text-sm">
                <FolderOpen size={14} /> <span className="hidden xs:inline">Документы</span><span className="xs:hidden">Док-ты</span>
              </TabsTrigger>
              <TabsTrigger value="team" className="gap-1.5 py-2 text-xs sm:text-sm">
                <Users size={14} /> Команда
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            <TabsContent value="workspace" className="mt-0">
              <WorkspaceTab
                project={project}
                onProjectUpdate={safeUpdate}
                onQuizOpenChange={canEdit ? setQuizOpen : undefined}
                readOnly={workspaceReadOnly}
                onMoveToNextStage={!canEdit ? undefined : () => {
                  const next = NEXT_COLUMN[project.column];
                  if (next) {
                    onMoveToColumn?.(project.id, next);
                    toast.success(`Проект перемещён в «${COLUMN_LABELS[next]}»`);
                  }
                }}
              />
            </TabsContent>

            <TabsContent value="history" className="mt-0">
              <HistoryTab project={project} />
            </TabsContent>

            <TabsContent value="documents" className="mt-0">
              <DocumentsTab project={project} readOnly={docsReadOnly} />
            </TabsContent>

            <TabsContent value="team" className="mt-0">
              <TeamTab project={project} />
            </TabsContent>

            {/* Request & Client info */}
            <div
              className={cn('mt-6 pt-4 border-t border-border', clientInfoReadOnly && '[&_button]:hidden [&_input]:hidden [&_textarea]:hidden pointer-events-none')}
            >
              <ProjectRequestClientInfo project={project} onProjectUpdate={safeUpdate} readOnly={clientInfoReadOnly} />
            </div>

            {/* Comments */}
            <div className="mt-6 pt-4 border-t border-border">
              <ProjectComments ref={commentsRef} entityType="project" entityId={project.id} readOnly={commentsReadOnly} />
            </div>
          </div>
        </Tabs>

        {/* Close project */}
        {canEdit && (
          <div className="px-5 py-4 border-t border-border shrink-0">
            {!showCloseForm ? (
              <Button
                variant="ghost"
                className="w-full gap-2 text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={() => setShowCloseForm(true)}
              >
                <XCircle size={16} /> Закрыть проект
              </Button>
            ) : (
              <div className="space-y-3">
                <p className="typo-section-label">Причина закрытия</p>
                <Textarea
                  placeholder="Опишите причину закрытия проекта..."
                  value={closeReason}
                  onChange={(e) => setCloseReason(e.target.value)}
                  className="min-h-[80px] resize-none"
                />
                <div className="flex gap-2">
                  <Button
                    variant="destructive"
                    size="sm"
                    className="flex-1"
                    disabled={!closeReason.trim()}
                    onClick={() => {
                      onCloseProject?.(project.id, closeReason.trim());
                      setShowCloseForm(false);
                      setCloseReason('');
                      onOpenChange(false);
                      toast.success('Проект закрыт');
                    }}
                  >
                    Подтвердить закрытие
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => { setShowCloseForm(false); setCloseReason(''); }}
                  >
                    Отмена
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
