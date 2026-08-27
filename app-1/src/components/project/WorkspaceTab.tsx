import { useState, useEffect, useCallback } from 'react';
import { format, isPast, differenceInDays } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Project, KanbanColumn } from '@/types/project';
import { generateStageTasks, ProjectTask, TaskPriority, TASK_STATUS_LABEL } from '@/types/project-tasks';
import { COLUMN_LABELS } from '@/types/kanban-guards';
import { useRole } from '@/contexts/RoleContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import {
  Circle, Loader2, CheckSquare, Square, AlertTriangle, ArrowRight, Plus, CalendarIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { tasksApi } from '@/services/api-extended';
import { getTaskStatusOverrides, saveTaskStatusOverride } from '@/services/task-status-overrides';

import { IncomingStageDetail } from './IncomingStageDetail';
import { SalesQuizStageDetail } from './SalesQuizStageDetail';
import { CPApprovalStageDetail } from './CPApprovalStageDetail';
import { ProductionStageDetail } from './ProductionStageDetail';
import { ApplicationsStageDetail } from './ApplicationsStageDetail';
import { InstallationStageDetail } from './StageDetails';
import { CommissioningStageDetail } from './CommissioningStageDetail';
import { DocumentsStageDetail } from './DocumentsStageDetail';
import { ContractStageDetail } from './ContractStageDetail';
import { ActivationStageDetail } from './ActivationStageDetail';
import { ExecutiveDocsStageDetail } from './ExecutiveDocsStageDetail';
import { ClosingDocsStageDetail } from './ClosingDocsStageDetail';
import { AftercareStageDetail } from './AftercareStageDetail';
import { MountingWorksCard } from './MountingWorksCard';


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

interface WorkspaceTabProps {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
  onQuizOpenChange?: (open: boolean) => void;
  onMoveToNextStage?: () => void;
  readOnly?: boolean;
}

// Map system role to task assignee_role strings
const ROLE_TO_ASSIGNEE: Partial<Record<string, string[]>> = {
  director: ['Менеджер', 'Гл. менеджер', 'Инженер', 'Бухгалтер', 'Гл. бухгалтер', 'Снабжение', 'Проектировщик'],
  deputy_director: ['Менеджер', 'Гл. менеджер', 'Инженер', 'Бухгалтер', 'Гл. бухгалтер', 'Снабжение', 'Проектировщик'],
  engineer: ['Инженер'],
  designer: ['Проектировщик'],
  chief_accountant: ['Гл. бухгалтер'],
  accountant: ['Бухгалтер', 'Пом. бухгалтера'],
  supply: ['Снабжение'],
  head_manager: ['Гл. менеджер', 'Менеджер'],
  object_manager: ['Менеджер', 'Менеджер объекта'],
  tech_director: ['Инженер', 'Тех. директор', 'Нач. монтажа'],
};

function TaskCard({ task, onManualComplete, onManualUncomplete }: {
  task: ProjectTask;
  onManualComplete?: (taskId: string) => void;
  onManualUncomplete?: (taskId: string) => void;
}) {
  const { role } = useRole();
  const isDone = task.status === 'done';
  const isManual = task.completion_type === 'manual';

  const allowedRoles = role ? (ROLE_TO_ASSIGNEE[role] || []) : [];
  const isAssignee = allowedRoles.includes(task.assignee_role);
  const isManagement = role === 'director' || role === 'deputy_director';
  const canToggle = isManual && (isAssignee || isManagement);

  return (
    <div className={cn(
      'flex items-center gap-2.5 py-2 px-2.5 rounded-lg typo-text border',
      isDone ? 'border-border/50 bg-transparent' : 'border-border bg-card',
    )}>
      {isDone && canToggle ? (
        <button onClick={() => onManualUncomplete?.(task.id)} className="shrink-0 hover:text-primary transition-colors">
          <CheckSquare size={14} className="text-status-success" />
        </button>
      ) : isDone ? (
        <CheckSquare size={14} className="text-status-success shrink-0" />
      ) : canToggle ? (
        <button onClick={() => onManualComplete?.(task.id)} className="shrink-0 hover:text-primary transition-colors">
          <Square size={14} className="text-muted-foreground" />
        </button>
      ) : (
        <Circle size={14} className="text-muted-foreground shrink-0" />
      )}
      <div className="flex-1 min-w-0">
        <span className={cn(isDone ? 'text-muted-foreground line-through' : 'text-foreground')}>{task.title}</span>
        {task.deadline && !isDone && (() => {
          const deadlineDate = new Date(task.deadline);
          const overdue = isPast(deadlineDate);
          const soon = !overdue && differenceInDays(deadlineDate, new Date()) <= 3;
          return (
            <span className={cn(
              'typo-descriptor text-[12px] flex items-center gap-0.5 mt-0.5',
              overdue ? 'text-status-error' : soon ? 'text-status-warning' : 'text-muted-foreground'
            )}>
              <CalendarIcon size={11} />
              {format(deadlineDate, 'd MMM', { locale: ru })}
            </span>
          );
        })()}
      </div>
      <Badge variant={isDone ? 'secondary' : 'outline'} className="shrink-0">{task.assignee_role}</Badge>
    </div>
  );
}

function TaskList({ tasks, onManualComplete, onManualUncomplete }: {
  tasks: ProjectTask[];
  onManualComplete?: (taskId: string) => void;
  onManualUncomplete?: (taskId: string) => void;
}) {
  if (tasks.length === 0) return null;
  return (
    <div className="mb-4">
      <div className="flex items-center justify-between mb-2">
        <h4 className="typo-section-label">
          Задачи этапа ({tasks.filter(t => t.status === 'done').length}/{tasks.length})
        </h4>
      </div>
      <div className="space-y-1">
        {tasks.map(task => (
          <TaskCard key={task.id} task={task} onManualComplete={onManualComplete} onManualUncomplete={onManualUncomplete} />
        ))}
      </div>
    </div>
  );
}

function StageContent({ project, onProjectUpdate, onQuizOpenChange }: { project: Project; onProjectUpdate?: (updates: Partial<Project>) => void; onQuizOpenChange?: (open: boolean) => void }) {
  switch (project.column) {
    case 'incoming': return <IncomingStageDetail project={project} onProjectUpdate={onProjectUpdate} />;
    case 'sales_quiz': return <SalesQuizStageDetail project={project} onProjectUpdate={onProjectUpdate} onQuizOpenChange={onQuizOpenChange} />;
    case 'cp_approval': return <CPApprovalStageDetail project={project} onProjectUpdate={onProjectUpdate} />;
    case 'supply': return <ContractStageDetail project={project} onProjectUpdate={onProjectUpdate} />;
    case 'installation': return <ProductionStageDetail project={project} onProjectUpdate={onProjectUpdate} />;
    case 'mounting': return (
      <div className="space-y-4">
        <InstallationStageDetail project={project} onProjectUpdate={onProjectUpdate} />
        <MountingWorksCard project={project} onProjectUpdate={onProjectUpdate} />
      </div>
    );
    case 'commissioning': return <ApplicationsStageDetail project={project} onProjectUpdate={onProjectUpdate} />;
    case 'handover_112': return <ActivationStageDetail project={project} onProjectUpdate={onProjectUpdate} />;
    case 'documents': return <ExecutiveDocsStageDetail project={project} onProjectUpdate={onProjectUpdate} />;
    case 'maintenance': return <ClosingDocsStageDetail project={project} onProjectUpdate={onProjectUpdate} />;
    case 'completed': return <AftercareStageDetail project={project} onProjectUpdate={onProjectUpdate} />;

    default: return null;
  }
}

export function WorkspaceTab({ project, onProjectUpdate, onQuizOpenChange, onMoveToNextStage, readOnly }: WorkspaceTabProps) {
  const { role } = useRole();
  const [overrideTick, setOverrideTick] = useState(0);
  const overrides = getTaskStatusOverrides();
  const autoTasks = generateStageTasks(project).map(t => {
    const ov = overrides[t.id];
    return ov ? { ...t, status: ov } : t;
  });
  const nextCol = NEXT_COLUMN[project.column];
  const isManagement = role === 'director' || role === 'deputy_director';
  const [createOpen, setCreateOpen] = useState(false);
  const [manualTasks, setManualTasks] = useState<ProjectTask[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);

  // Load manual tasks from backend
  const loadManualTasks = useCallback(async () => {
    setLoadingTasks(true);
    try {
      const backendTasks = await tasksApi.getAll({
        project_id: project.id,
        stage: project.column,
      });
      const mapped: ProjectTask[] = backendTasks.map((t: any) => ({
        id: `manual-${t.id}`,
        _backendId: String(t.id),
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
      console.warn('[WorkspaceTab] Failed to load tasks', e);
    } finally {
      setLoadingTasks(false);
    }
  }, [project.id, project.column, project.title]);

  useEffect(() => {
    loadManualTasks();
  }, [loadManualTasks]);

  // Listen to localStorage changes (when EngineerBoard saves overrides in another tab/component)
  useEffect(() => {
    const handler = () => {
      setOverrideTick(t => t + 1);
      // Re-fetch backend manual tasks too — their status может измениться из /tasks
      loadManualTasks();
    };
    window.addEventListener('storage', handler);
    window.addEventListener('task-status-override-changed', handler);
    return () => {
      window.removeEventListener('storage', handler);
      window.removeEventListener('task-status-override-changed', handler);
    };
  }, [loadManualTasks]);

  const tasks = [...autoTasks, ...manualTasks];

  const ASSIGNEE_ROLES = ['Менеджер', 'Гл. менеджер', 'Инженер', 'Бухгалтер', 'Гл. бухгалтер', 'Снабжение', 'Проектировщик'];
  const STAGE_OPTIONS: KanbanColumn[] = ['incoming', 'sales_quiz', 'cp_approval', 'supply', 'installation', 'mounting', 'commissioning', 'handover_112', 'documents', 'maintenance'];
  const [newTitle, setNewTitle] = useState('');
  const [newAssignee, setNewAssignee] = useState('');
  const [newPriority, setNewPriority] = useState<TaskPriority>('medium');
  const [newDeadline, setNewDeadline] = useState<Date | undefined>(undefined);
  const [newStage, setNewStage] = useState<KanbanColumn>(project.column);

  const handleManualComplete = async (taskId: string) => {
    if (taskId.endsWith('-at3b') || taskId === 'at3b') {
      if (!project.sales.cp_generated) { toast.error('Сначала сгенерируйте КП'); return; }
      onProjectUpdate?.({ sales: { ...project.sales, cp_status: 'sent' } });
      toast.success('КП отмечено как отправленное');
      return;
    }
    // For manual tasks — update on backend
    if (taskId.startsWith('manual-')) {
      const task = manualTasks.find(t => t.id === taskId);
      const backendId = (task as any)?._backendId;
      if (backendId) {
        try {
          await tasksApi.update(backendId, { status: 'done' });
          toast.success('Задача завершена');
          loadManualTasks();
        } catch (e) {
          console.warn('Failed to complete task', e);
        }
      }
      return;
    }
    // Auto-task — store override locally
    saveTaskStatusOverride(taskId, 'done');
    setOverrideTick(t => t + 1);
    toast.success('Задача завершена');
  };

  const handleManualUncomplete = async (taskId: string) => {
    if (taskId.endsWith('-at3b') || taskId === 'at3b') {
      onProjectUpdate?.({ sales: { ...project.sales, cp_status: 'none' } });
      toast.success('Задача возвращена в работу');
      return;
    }
    if (taskId.startsWith('manual-')) {
      const task = manualTasks.find(t => t.id === taskId);
      const backendId = (task as any)?._backendId;
      if (backendId) {
        try {
          await tasksApi.update(backendId, { status: 'todo' });
          toast.success('Задача возвращена в работу');
          loadManualTasks();
        } catch (e) {
          console.warn('Failed to uncomplete task', e);
        }
      }
      return;
    }
    // Auto-task — clear override
    saveTaskStatusOverride(taskId, null);
    setOverrideTick(t => t + 1);
    toast.success('Задача возвращена в работу');
  };

  const handleCreateTask = async () => {
    if (!newTitle || !newAssignee) {
      toast.error('Заполните все поля');
      return;
    }
    try {
      await tasksApi.create({
        project_id: Number(project.id),
        title: newTitle,
        assignee_role: newAssignee,
        status: 'todo',
        priority: newPriority,
        stage: newStage,
        is_manual: true,
        created_by: 'Директор',
        deadline: newDeadline ? format(newDeadline, 'yyyy-MM-dd') : undefined,
      });
      toast.success('Задача создана');
      setNewTitle('');
      setNewAssignee('');
      setNewPriority('medium');
      setNewDeadline(undefined);
      setNewStage(project.column);
      setCreateOpen(false);
      loadManualTasks();
    } catch (e) {
      console.warn('Failed to create task', e);
      toast.error('Ошибка создания задачи');
    }
  };

  return (
    <div>
      {isManagement && !readOnly && (
        <div className="mb-3 flex justify-end">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setCreateOpen(true)}>
            <Plus size={14} />
            Поставить задачу
          </Button>
        </div>
      )}

      <TaskList
        tasks={tasks}
        onManualComplete={readOnly ? undefined : handleManualComplete}
        onManualUncomplete={readOnly ? undefined : handleManualUncomplete}
      />

      {nextCol && onMoveToNextStage && !readOnly && (
        <Button className="w-full gap-2 mb-4" onClick={onMoveToNextStage}>
          Перейти в «{COLUMN_LABELS[nextCol]}»
          <ArrowRight size={16} />
        </Button>
      )}

      <div className={readOnly ? '[&_button]:hidden [&_input]:hidden [&_textarea]:hidden pointer-events-none' : ''}>
        <StageContent project={project} onProjectUpdate={readOnly ? undefined : onProjectUpdate} onQuizOpenChange={readOnly ? undefined : onQuizOpenChange} />
      </div>

      {isManagement && !readOnly && (
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent className="sm:max-w-[420px]">
            <DialogHeader>
              <DialogTitle>Новая задача для «{project.title}»</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div>
                <Label className="mb-1.5 block">Название *</Label>
                <Input value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="Описание задачи…" />
              </div>
              <div>
                <Label className="mb-1.5 block">Исполнитель (роль) *</Label>
                <Select value={newAssignee} onValueChange={setNewAssignee}>
                  <SelectTrigger><SelectValue placeholder="Выберите роль" /></SelectTrigger>
                  <SelectContent>
                    {ASSIGNEE_ROLES.map(r => (
                      <SelectItem key={r} value={r}>{r}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="mb-1.5 block">Этап</Label>
                <Select value={newStage} onValueChange={v => setNewStage(v as KanbanColumn)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STAGE_OPTIONS.map(s => (
                      <SelectItem key={s} value={s}>{COLUMN_LABELS[s]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="mb-1.5 block">Приоритет</Label>
                <Select value={newPriority} onValueChange={v => setNewPriority(v as TaskPriority)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="high">Высокий</SelectItem>
                    <SelectItem value="medium">Средний</SelectItem>
                    <SelectItem value="low">Низкий</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="mb-1.5 block">Дедлайн</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        'w-full justify-start text-left font-normal',
                        !newDeadline && 'text-muted-foreground'
                      )}
                    >
                      <CalendarIcon size={14} className="mr-2" />
                      {newDeadline ? format(newDeadline, 'd MMMM yyyy', { locale: ru }) : 'Выберите дату'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={newDeadline}
                      onSelect={setNewDeadline}
                      initialFocus
                      className={cn("p-3 pointer-events-auto")}
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>Отмена</Button>
              <Button onClick={handleCreateTask}>Создать</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
