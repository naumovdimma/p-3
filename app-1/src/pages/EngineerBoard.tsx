import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from '@/lib/router-compat';
import { TASK_ROLE_TO_ASSIGNEE, isInstallationTask } from '@/services/operational-analytics';
import { projectsApi, filesApi, employeesApi } from '@/services/api';
import type { BackendFile, BackendTask } from '@/services/api-records';
import { taskDeadline, toProjectTask } from '@/lib/task-record';
import { commentsApi, tasksApi, installerAssignmentApi } from '@/services/api-extended';
import { getStoredUser } from '@/services/auth';
import { useRole, UserRole, ROLE_LABELS } from '@/contexts/RoleContext';
import { Project, QuestionnaireData, ProjectWorkType, Employee } from '@/types/project';
import { generateAllProjectTasks, filterCancelledProjectTasks, ProjectTask, ProjectSubTask, TaskStatus, TaskPriority, TaskAttachment, TASK_STATUS_LABEL } from '@/types/project-tasks';
import { HardHat } from 'lucide-react';
import { COLUMN_LABELS } from '@/types/kanban-guards';
import { MONTHLY_ID_OFFSET, monthlyApi, monthlyFilesApi } from '@/services/monthly-projects';
import { monthlyManualTasksApi } from '@/services/monthly-manual-tasks';
import { generateMonthlyProjectTasks } from '@/services/monthly-tasks';
import type { MonthlyProject } from '@/types/monthly-project';
import { OBJECT_STATUS_LABELS, type ObjectPassport } from '@/types/object-passport';
import { objectsApi, openObjectPassport, subscribeObjects } from '@/services/object-passports';
import { resolveBackendAssetUrl } from '@/services/asset-url';
import { normAddr, monthlyStageLabel } from '@/services/object-links';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';
import {
  Clock, Wrench, CheckCircle2, MapPin, AlertTriangle, MessageSquare,
  Search, SlidersHorizontal, X, Columns3, CalendarDays, Plus, Users, Upload, FileText, Trash2, Paperclip, Send, ExternalLink, Phone, Mail, Building2, Briefcase,
} from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Calendar } from '@/components/ui/calendar';
import { toast } from 'sonner';
import {
  format, startOfMonth, endOfMonth, eachDayOfInterval, getDay,
  addMonths, subMonths, isToday,
} from 'date-fns';
import { ru } from 'date-fns/locale';

// ── Types ──

type BoardTaskStatus = 'queue' | 'in_progress' | 'done';
type ViewMode = 'kanban' | 'schedule';
type PriorityFilter = 'high' | 'medium' | 'low';

const QUESTIONNAIRE_SYSTEM_LABELS: Record<string, string> = {
  fire: 'АПС', soue: 'СОУЭ', video: 'Видеонаблюдение', access: 'СКУД', alarm: 'ОС',
};
const QUESTIONNAIRE_OBJECT_TYPES: Record<string, string> = {
  residential: 'Жилой', commercial: 'Коммерческий', industrial: 'Промышленный',
  social: 'Социальный', other: 'Другое',
};

/** Wrapper around ProjectTask for the board UI */
interface BoardTask {
  task: ProjectTask;
  boardStatus: BoardTaskStatus;
  /** ФИО сотрудника, на которого фактически ложится задача (по команде проекта) */
  assigneeName?: string;
}

interface BoardFilters {
  search: string;
  priorities: PriorityFilter[];
  assigneeRole: string; // for director filter — empty means all
  /** Фильтр по конкретному сотруднику (deep-link с дашборда) */
  assigneeName: string;
}

const emptyFilters: BoardFilters = {
  search: '',
  priorities: [],
  assigneeRole: '',
  assigneeName: '',
};

// ── Role → assignee_role mapping for task filtering ──

const ROLE_TASK_FILTER: Partial<Record<UserRole, string[]>> = {
  engineer: ['Инженер'],
  designer: ['Проектировщик'],
  chief_accountant: ['Гл. бухгалтер'],
  accountant: ['Бухгалтер', 'Пом. бухгалтера'],
  supply: ['Снабжение'],
  head_manager: ['Гл. менеджер', 'Менеджер'],
  object_manager: ['Менеджер', 'Менеджер объекта'],
  tech_director: ['Инженер', 'Тех. директор', 'Нач. монтажа'],
  installation_team: ['Монтажная бригада', 'Инженер'],
  // director & deputy_director see all tasks (no filter)
};

const MANAGEMENT_ROLES: UserRole[] = ['director', 'deputy_director'];

function getTaskContractId(task: ProjectTask): string | undefined {
  const projectId = Number(task.project_id);
  return task.monthly_project_id ?? (projectId > MONTHLY_ID_OFFSET ? String(projectId - MONTHLY_ID_OFFSET) : undefined);
}

function isAssignedContractTask(task: ProjectTask): boolean {
  return Boolean(task.assignee_employee_id && getTaskContractId(task));
}

// ── Constants ──

const PRIORITY_CONFIG: Record<TaskPriority, { label: string; className: string }> = {
  low: { label: 'Низкий', className: 'bg-status-info-bg text-status-info' },
  medium: { label: 'Средний', className: 'bg-status-warning-bg text-status-warning' },
  high: { label: 'Высокий', className: 'bg-status-error-bg text-status-error' },
};

const STATUS_LABELS: Record<BoardTaskStatus, string> = {
  queue: 'Очередь',
  in_progress: 'В работе',
  done: 'Завершено',
};

const COLUMNS: { key: BoardTaskStatus; label: string; icon: typeof Clock; color: string }[] = [
  { key: 'queue', label: 'Очередь', icon: Clock, color: 'text-muted-foreground' },
  { key: 'in_progress', label: 'В работе', icon: Wrench, color: 'text-status-info' },
  { key: 'done', label: 'Завершённые', icon: CheckCircle2, color: 'text-status-success' },
];

const WEEKDAY_NAMES = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

// ── Map ProjectTask.status to board status ──

function toBoardStatus(status: TaskStatus): BoardTaskStatus {
  if (status === 'done') return 'done';
  if (status === 'in_progress') return 'in_progress';
  return 'queue';
}

// ── Dynamic priority based on deadline ──

function getEffectivePriority(t: ProjectTask): TaskPriority {
  if (t.status === 'done') return t.priority;
  if (!t.deadline) return t.priority;
  const now = new Date();
  const dl = taskDeadline(t.deadline);
  const diffMs = dl.getTime() - now.getTime();
  const diffDays = diffMs / (1000 * 60 * 60 * 24);
  if (diffDays < 0) return 'high'; // overdue
  if (diffDays <= 2) return 'high';
  if (diffDays <= 5) {
    if (t.priority === 'low') return 'medium';
    return 'high';
  }
  return t.priority;
}

// ── Filter logic ──

function applyFilters(tasks: BoardTask[], filters: BoardFilters): BoardTask[] {
  return tasks.filter(bt => {
    const t = bt.task;
    if (filters.search) {
      const q = filters.search.toLowerCase();
      const searchable = [t.project_title, t.title, t.assignee_role, COLUMN_LABELS[t.stage] || ''].join(' ').toLowerCase();
      if (!searchable.includes(q)) return false;
    }
    if (filters.priorities.length > 0 && !filters.priorities.includes(getEffectivePriority(t))) return false;
    if (filters.assigneeRole && t.assignee_role !== filters.assigneeRole) return false;
    if (filters.assigneeName && (bt.assigneeName || 'Не назначен') !== filters.assigneeName) return false;
    return true;
  });
}

function countActiveFilters(filters: BoardFilters): number {
  let c = 0;
  if (filters.priorities.length) c++;
  if (filters.assigneeRole) c++;
  if (filters.assigneeName) c++;
  return c;
}

// ── Checkbox group helper ──

function FilterCheckboxGroup<T extends string>({ items, selected, onChange, labels }: {
  items: T[]; selected: T[]; onChange: (v: T[]) => void; labels: Record<T, string>;
}) {
  return (
    <div className="space-y-1.5">
      {items.map(item => (
        <label key={item} className="flex items-center gap-2 cursor-pointer py-0.5">
          <Checkbox
            checked={selected.includes(item)}
            onCheckedChange={(checked) => {
              onChange(checked ? [...selected, item] : selected.filter(v => v !== item));
            }}
          />
          <span className="typo-text">{labels[item]}</span>
        </label>
      ))}
    </div>
  );
}

// ── Task Card ──

function TaskCard({ bt, onOpen, onDragStart }: {
  bt: BoardTask;
  onOpen: (bt: BoardTask) => void;
  onDragStart: (e: React.DragEvent, bt: BoardTask) => void;
}) {
  const t = bt.task;
  const effectivePrio = getEffectivePriority(t);
  const prio = PRIORITY_CONFIG[effectivePrio];
  const doneCount = t.subtasks.filter(s => s.done).length;
  const totalSubs = t.subtasks.length;
  const progress = totalSubs > 0 ? Math.round((doneCount / totalSubs) * 100) : (bt.boardStatus === 'done' ? 100 : 0);

  const priorityStripeColor = effectivePrio === 'high' ? 'bg-status-error' : effectivePrio === 'medium' ? 'bg-status-warning' : 'bg-status-success';
  const commentCount = t.subtasks.length > 0 ? Math.min(t.subtasks.length, 3) : 0; // mock comment count

  const isDone = bt.boardStatus === 'done';

  return (
    <motion.div
      layout
      draggable
      onDragStart={(e) => onDragStart(e as unknown as React.DragEvent, bt)}
      onClick={() => onOpen(bt)}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      className={cn(
        'bg-card rounded-xl border border-kanban-card-border cursor-grab active:cursor-grabbing',
        'hover:border-kanban-card-hover transition-colors select-none overflow-hidden flex',
        isDone && 'opacity-60',
      )}
    >
      {/* Priority color stripe */}
      <div className={cn('w-1 shrink-0 rounded-l-xl', isDone ? 'bg-status-success' : priorityStripeColor)} />

      <div className="flex-1 p-3.5 min-w-0">
        {progress > 0 && (
          <div className="w-full h-1 rounded-full bg-muted mb-3 overflow-hidden">
            <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${progress}%` }} />
          </div>
        )}
        <div className="flex items-start justify-between gap-2 mb-1.5">
          <h4 className={cn(
            'typo-text font-medium text-card-foreground leading-tight line-clamp-2',
            isDone && 'line-through text-muted-foreground',
          )}>
            {t.title}
          </h4>
          {!isDone && effectivePrio === 'high' && <AlertTriangle size={14} className="text-status-error shrink-0 mt-0.5" />}
          {isDone && <CheckCircle2 size={14} className="text-status-success shrink-0 mt-0.5" />}
        </div>
        <p className="typo-descriptor mb-3 truncate">{t.project_title}</p>
        {t.deadline && (
          <div className={cn(
            'flex items-center gap-1 typo-descriptor text-[12px] mb-2',
            t.status !== 'done' && taskDeadline(t.deadline) < new Date() ? 'text-status-error' : 'text-muted-foreground'
          )}>
            <CalendarDays size={11} />
            {format(taskDeadline(t.deadline), 'd MMM', { locale: ru })}
          </div>
        )}
        <div className="flex items-center justify-between">
          {/* Avatar bottom-left */}
          <div className="flex items-center gap-1.5">
            <Avatar className="h-6 w-6">
              <AvatarFallback className="text-[10px] bg-muted">{t.assignee_role.slice(0, 2)}</AvatarFallback>
            </Avatar>
          </div>
          <div className="flex items-center gap-3 text-muted-foreground">
            {t.requires_attachment && (
              <div className="flex items-center gap-0.5">
                <Paperclip size={12} />
                <span className="typo-descriptor">1</span>
              </div>
            )}
            <div className="flex items-center gap-0.5">
              <MessageSquare size={12} />
              <span className="typo-descriptor">{commentCount}</span>
            </div>
            {totalSubs > 0 && <span className="typo-descriptor">{doneCount}/{totalSubs}</span>}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

// ── Column ──

function BoardColumn({ colDef, tasks, onOpen, onDragStart, onDrop }: {
  colDef: typeof COLUMNS[0];
  tasks: BoardTask[];
  onOpen: (bt: BoardTask) => void;
  onDragStart: (e: React.DragEvent, bt: BoardTask) => void;
  onDrop: (e: React.DragEvent, status: BoardTaskStatus) => void;
}) {
  const [dragOver, setDragOver] = useState(false);

  return (
    <div
      className={cn(
        'flex flex-col min-w-[280px] w-[280px] rounded-xl transition-colors',
        dragOver ? 'bg-primary/5' : 'bg-kanban-bg'
      )}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { setDragOver(false); onDrop(e, colDef.key); }}
    >
      <div className="flex items-center justify-between px-3 py-3">
        <div className="flex items-center gap-2">
          <colDef.icon size={16} className={colDef.color} />
          <h3 className="typo-section-label">{colDef.label}</h3>
          <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground font-medium" style={{ fontSize: '14px' }}>
            {tasks.length}
          </span>
        </div>
      </div>
      <div className="flex-1 px-2 pb-2 space-y-2 overflow-y-auto min-h-0 scrollbar-thin">
        {tasks.map(bt => (
          <TaskCard key={bt.task.id} bt={bt} onOpen={onOpen} onDragStart={onDragStart} />
        ))}
        {tasks.length === 0 && (
          <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
            <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-2">
              <span className="text-lg">📋</span>
            </div>
            <p className="typo-descriptor">Нет задач</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Schedule View ──

function ScheduleView({ tasks, onOpen }: { tasks: BoardTask[]; onOpen: (bt: BoardTask) => void }) {
  const [calMonth, setCalMonth] = useState(new Date());

  const getDisplayDate = (task: ProjectTask) => task.deadline || task.scheduledDate;

  const monthStart = startOfMonth(calMonth);
  const monthEnd = endOfMonth(calMonth);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const firstDayOffset = (getDay(monthStart) + 6) % 7;

  const tasksByDate = useMemo(() => {
    const map: Record<string, BoardTask[]> = {};
    tasks.forEach(bt => {
      const displayDate = getDisplayDate(bt.task);
      if (!displayDate) return;
      const key = format(new Date(displayDate), 'yyyy-MM-dd');
      if (!map[key]) map[key] = [];
      map[key].push(bt);
    });
    return map;
  }, [tasks]);

  const sortedTasks = useMemo(() => {
    const active = tasks
      .filter(bt => bt.boardStatus !== 'done')
      .sort((a, b) => (getDisplayDate(a.task) || '9999').localeCompare(getDisplayDate(b.task) || '9999'));
    const done = tasks
      .filter(bt => bt.boardStatus === 'done')
      .sort((a, b) => (getDisplayDate(b.task) || '0').localeCompare(getDisplayDate(a.task) || '0'));
    return [...active, ...done];
  }, [tasks]);
  const activeCount = sortedTasks.filter(bt => bt.boardStatus !== 'done').length;

  return (
    <div className="flex flex-col lg:flex-row gap-4 px-3 md:px-4 pb-4 flex-1 min-h-0 overflow-hidden">
      <div className="flex-1 min-w-0 flex flex-col">
        <h3 className="typo-section-label px-2 py-2 mb-1">Активные задачи ({activeCount})</h3>
        <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 scrollbar-thin">
          {sortedTasks.map(bt => {
            const t = bt.task;
            const prio = PRIORITY_CONFIG[getEffectivePriority(t)];
            const doneCount = t.subtasks.filter(s => s.done).length;
            const displayDate = getDisplayDate(t);
            const statusCfg = COLUMNS.find(c => c.key === bt.boardStatus)!;
            const StatusIcon = statusCfg.icon;
            const isDone = bt.boardStatus === 'done';
            return (
              <div
                key={t.id}
                onClick={() => onOpen(bt)}
                className={cn(
                  "flex items-center gap-3 p-3 rounded-lg border bg-card hover:border-kanban-card-hover transition-colors cursor-pointer",
                  isDone && "opacity-60"
                )}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={cn("text-sm font-medium text-foreground truncate", isDone && "line-through text-muted-foreground")}>{t.title}</span>
                    <Badge variant="secondary" className="text-xs shrink-0">{t.assignee_role}</Badge>
                  </div>
                  <div className="flex items-center gap-3 typo-descriptor">
                    <span className={cn("truncate", isDone && "line-through")}>{t.project_title}</span>
                    <span className={cn("flex items-center gap-1", statusCfg.color)}>
                      <StatusIcon size={12} />
                      {statusCfg.label}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {displayDate && (
                    <span className={cn(
                      'text-xs flex items-center gap-1',
                      !isDone && t.deadline && taskDeadline(t.deadline) < new Date() ? 'text-status-error' : 'text-muted-foreground'
                    )}>
                      <CalendarDays size={12} />
                      {format(new Date(displayDate), 'd MMM', { locale: ru })}
                    </span>
                  )}
                  <span className={cn('status-chip text-xs', prio.className)}>{prio.label}</span>
                  {t.subtasks.length > 0 && <span className="typo-descriptor">{doneCount}/{t.subtasks.length}</span>}
                </div>
              </div>
            );
          })}
          {sortedTasks.length === 0 && (
            <div className="text-center text-muted-foreground text-sm py-12">Нет активных задач</div>
          )}
        </div>
      </div>

      <div className="w-full lg:w-[340px] shrink-0 flex flex-col bg-kanban-bg rounded-xl p-3">
        <div className="flex items-center justify-between mb-3">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setCalMonth(prev => subMonths(prev, 1))}>
            <span className="text-sm">‹</span>
          </Button>
          <span className="text-sm font-medium text-foreground capitalize">
            {format(calMonth, 'LLLL yyyy', { locale: ru })}
          </span>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setCalMonth(prev => addMonths(prev, 1))}>
            <span className="text-sm">›</span>
          </Button>
        </div>

        <div className="grid grid-cols-7 gap-0.5 mb-1">
          {WEEKDAY_NAMES.map(d => (
            <div key={d} className="text-center text-xs text-muted-foreground font-medium py-1">{d}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-0.5 flex-1 auto-rows-fr">
          {Array.from({ length: firstDayOffset }).map((_, i) => (
            <div key={`empty-${i}`} />
          ))}
          {days.map(day => {
            const dateKey = format(day, 'yyyy-MM-dd');
            const dayTasks = tasksByDate[dateKey] || [];
            const today = isToday(day);

            return (
              <div
                key={dateKey}
                className={cn(
                  'relative rounded-md p-0.5 min-h-[40px] flex flex-col items-center',
                  today && 'bg-primary/10 ring-1 ring-primary/30',
                  dayTasks.length > 0 && !today && 'bg-card',
                )}
              >
                <span className={cn('text-xs', today ? 'font-bold text-primary' : 'text-foreground')}>
                  {format(day, 'd')}
                </span>
                {dayTasks.length > 0 && (
                  <div className="flex gap-0.5 mt-0.5 flex-wrap justify-center">
                    {dayTasks.slice(0, 3).map(bt => (
                      <div
                        key={bt.task.id}
                        className={cn(
                          'w-1.5 h-1.5 rounded-full',
                          bt.task.priority === 'high' ? 'bg-status-error' :
                          bt.task.priority === 'medium' ? 'bg-status-warning' : 'bg-status-info',
                        )}
                        title={`${bt.task.project_title} — ${bt.task.title}`}
                      />
                    ))}
                    {dayTasks.length > 3 && (
                      <span className="text-[9px] text-muted-foreground">+{dayTasks.length - 3}</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-3 mt-3 pt-2 border-t border-border">
          <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-status-error" /><span className="text-xs text-muted-foreground">Высокий</span></div>
          <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-status-warning" /><span className="text-xs text-muted-foreground">Средний</span></div>
          <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-status-info" /><span className="text-xs text-muted-foreground">Низкий</span></div>
        </div>
      </div>
    </div>
  );
}

// ── Task overrides (shared server-side store, see services/task-status-overrides) ──
import {
  getTaskStatusOverrides,
  saveTaskStatusOverride as _saveTaskStatusOverride,
  getTaskAttachments,
  saveTaskAttachments,
  getTaskDeadlineOverrides,
  saveTaskDeadlineOverride,
  getSubtaskOverrides,
  saveSubtaskOverrides,
} from '@/services/task-status-overrides';

function saveTaskStatusOverride(taskId: string, status: TaskStatus | null) {
  _saveTaskStatusOverride(taskId, status);
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

// ── Installer picker block (used inside the "Назначение монтажника начальником" task) ──

function InstallerPickerBlock({ project, onAssigned }: { project: Project; onAssigned: () => void }) {
  const { role } = useRole();
  const canAssign = role === 'director' || role === 'deputy_director' || role === 'tech_director';
  const [installers, setInstallers] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!canAssign) return;
    setLoading(true);
    employeesApi.getByRole('installation_team').then(async (team) => {
      if (team.length > 0) return team;
      return employeesApi.getByRole('engineer');
    }).then(setInstallers).finally(() => setLoading(false));
  }, [canAssign]);

  if (!canAssign) {
    return (
      <div className="p-3 rounded-lg border border-status-warning/30 bg-status-warning/5">
        <p className="text-sm text-status-warning font-medium">Только тех. директор может назначить монтажника</p>
      </div>
    );
  }

  if (project.sales.installer_assigned_id) {
    return (
      <div className="p-3 rounded-lg border border-border bg-card flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
          <HardHat size={16} className="text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-foreground">{project.sales.installer_assigned_name}</p>
          <p className="text-xs text-muted-foreground">Назначен монтажник</p>
        </div>
        <Badge variant="default" className="shrink-0">Готово</Badge>
      </div>
    );
  }

  const handleAssign = async (empId: string) => {
    const emp = installers.find(e => e.id === empId);
    if (!emp) return;
    setSaving(true);
    try {
      await installerAssignmentApi.assign(project.id, emp.id);
      toast.success(`Монтажник ${emp.name} назначен`);
      onAssigned();
    } catch (e) {
      console.error('[InstallerPickerBlock] update failed', e);
      toast.error('Не удалось сохранить назначение');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-lg border border-border bg-card p-3 space-y-2">
      <div className="flex items-center gap-2">
        <HardHat size={14} className="text-muted-foreground" />
        <h4 className="text-sm font-medium text-foreground">Выберите монтажника</h4>
      </div>
      <p className="text-xs text-muted-foreground">
        Менеджер запросил монтажника. Выберите сотрудника монтажной бригады и подтвердите назначение.
      </p>
      <Select onValueChange={handleAssign} disabled={saving || loading}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder={loading ? 'Загрузка...' : saving ? 'Сохранение...' : 'Выберите монтажника'} />
        </SelectTrigger>
        <SelectContent>
          {installers.map(e => (
            <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
          ))}
          {installers.length === 0 && !loading && (
            <div className="px-3 py-2 text-sm text-muted-foreground">Нет доступных монтажников</div>
          )}
        </SelectContent>
      </Select>
    </div>
  );
}

// ── Task detail sheet ──

function TaskDetailSheet({ bt, open, onOpenChange, onSubtaskToggle, onDeadlineChange, onSubtaskAdd, onSubtaskDelete, onStatusChange, projects, onOpenProject, onProjectChange }: {
  bt: BoardTask | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubtaskToggle: (taskId: string, subtaskId: string) => void;
  onDeadlineChange: (taskId: string, deadline: string | undefined) => void;
  onSubtaskAdd: (taskId: string, subtask: ProjectSubTask) => void;
  onSubtaskDelete: (taskId: string, subtaskId: string) => void;
  onStatusChange: (bt: BoardTask, targetStatus: BoardTaskStatus) => void;
  projects: Project[];
  onOpenProject?: (projectId: string) => void;
  onProjectChange?: () => void;
}) {
  const { role } = useRole();
  const navigate = useNavigate();
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [deadline, setDeadline] = useState<Date | undefined>(undefined);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');

  const project = bt ? projects.find(p => p.id === bt.task.project_id) : undefined;
  const t = bt?.task;

  // ── Связанные сущности: лид, паспорт объекта, договор ТО ──
  const [linkedObjects, setLinkedObjects] = useState<ObjectPassport[]>([]);
  const [linkedMonthly, setLinkedMonthly] = useState<MonthlyProject[]>([]);
  useEffect(() => {
    if (!open) return;
    objectsApi.refresh().then(setLinkedObjects).catch(() => setLinkedObjects(objectsApi.list()));
    monthlyApi.refresh().then(setLinkedMonthly).catch(() => setLinkedMonthly(monthlyApi.list()));
  }, [open]);

  const monthlyId = t ? getTaskContractId(t) : undefined;
  const monthlyProject = linkedMonthly.find(m => String(m.id) === monthlyId);

  const relatedAddress = project?.address
    || monthlyProject?.addresses?.[0]?.address
    || undefined;

  const relatedObject = useMemo(() => {
    const target = normAddr(relatedAddress);
    const pid = project?.object_id ?? monthlyProject?.object_id;
    return linkedObjects.find(o =>
      (pid && String(pid) === o.id) || (!!target && normAddr(o.address) === target));
  }, [linkedObjects, relatedAddress, project?.object_id, monthlyProject?.object_id]);

  const projectId = project?.id;
  const taskId = t?.id;
  const taskTitle = t?.title;
  const backendTaskId = t?._backendId;
  const taskDiscussionId = !projectId && backendTaskId ? String(backendTaskId) : undefined;
  const canDeleteFiles = role && ['director', 'deputy_director', 'head_manager', 'object_manager', 'admin'].includes(role);
  const [sendingComment, setSendingComment] = useState(false);
  const taskDue = t?.deadline;
  const [projectComments, setProjectComments] = useState<Array<{ id: string; author_name: string; text: string; created_at: string; task_id?: number | string | null; task_title?: string | null }>>([]);
  useEffect(() => {
    setProjectComments([]);
    if (!open || !taskId || (!projectId && !taskDiscussionId)) return;
    let active = true;
    const discussion = projectId ? commentsApi.getByProject(projectId) : commentsApi.getByTask(String(taskDiscussionId));
    discussion.then((data) => {
      if (active) setProjectComments(data.map((c) => ({
        id: String(c.id),
        author_name: c.author_name || '',
        text: c.text || '',
        created_at: c.created_at || '',
        task_id: c.task_id || null,
        task_title: c.task_title || (String(c.task_id ?? '') === taskId ? taskTitle : null),
      })));
    }).catch(() => { if (active) setProjectComments([]); });
    return () => { active = false; };
  }, [projectId, open, taskId, taskTitle, taskDiscussionId]);

  const [projectFiles, setProjectFiles] = useState<BackendFile[]>([]);
  useEffect(() => {
    setProjectFiles([]);
    if (!projectId || !open) return;
    let active = true;
    filesApi.getByProject(projectId).then(files => { if (active) setProjectFiles(files); });
    return () => { active = false; };
  }, [projectId, open]);

  useEffect(() => {
    if (!taskId || !open) return;
    setDeadline(taskDue ? taskDeadline(taskDue) : undefined);
    setAttachments(backendTaskId ? [] : getTaskAttachments(taskId));
    const backendId = Number(backendTaskId);
    if (!Number.isInteger(backendId) || backendId <= 0) return;
    let active = true;
    filesApi.getByTask(backendId).then(files => {
      if (active) setAttachments(files.map(file => ({
        id: String(file.id), name: file.original_name, size: Number(file.size || 0),
        uploaded_at: file.created_at, url: resolveBackendAssetUrl(file.path),
      })));
    }).catch(() => { if (active) toast.error('Не удалось загрузить вложения задачи'); });
    return () => { active = false; };
  }, [taskId, backendTaskId, taskDue, open]);
  const [fileDragOver, setFileDragOver] = useState(false);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const isImageName = (name: string) => /\.(jpg|jpeg|png|gif|webp|heic|svg|bmp)$/i.test(name);

  if (!bt || !t) return null;
  const KANBAN_ROLES: UserRole[] = ['director', 'deputy_director', 'tech_director', 'head_manager', 'object_manager'];
  const canAccessProject = role ? KANBAN_ROLES.includes(role) : false;
  const prio = PRIORITY_CONFIG[getEffectivePriority(t)];
  const isDeadlineOverdue = Boolean(t.deadline && taskDeadline(t.deadline) < new Date() && t.status !== 'done');

  const processDroppedFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    let numericTaskId = Number(t._backendId);
    try {
      if (!Number.isInteger(numericTaskId) || numericTaskId <= 0) {
        if (!project) throw new Error('Не удалось определить проект задачи');
        const synced = await tasksApi.syncAuto({
          project_id: project.id,
          system_key: t.id,
          title: t.title,
          description: t.description,
          assignee_role: t.assignee_role,
          status: t.status,
          priority: t.priority,
          deadline: t.deadline || null,
          stage: t.stage,
        });
        numericTaskId = Number(synced.id);
        if (!Number.isInteger(numericTaskId) || numericTaskId <= 0) {
          throw new Error('Синхронизация задачи вернула некорректный идентификатор');
        }
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Не удалось синхронизировать задачу');
      return;
    }
    const newAttachments: TaskAttachment[] = [];
    try {
      for (const file of Array.from(files)) {
        const uploaded = await filesApi.uploadForTask(numericTaskId, project?.id || '', file, 'task_attachment');
        newAttachments.push({ id: uploaded.id, name: uploaded.name, size: file.size,
          uploaded_at: uploaded.uploaded_at, url: resolveBackendAssetUrl(uploaded.url) });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Не удалось прикрепить файл');
    }
    if (!newAttachments.length) return;
    setAttachments(prev => [...prev, ...newAttachments]);
    if (!backendTaskId) saveTaskAttachments(t.id, [...attachments, ...newAttachments]);
    toast.success(`${newAttachments.length} файл(ов) прикреплено`);
    if (project) {
      setTimeout(() => {
        filesApi.getByProject(project.id).then(setProjectFiles).catch(() => {});
      }, 1500);
    }
  };


  const handleFileUpload = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.onchange = (e) => {
      processDroppedFiles((e.target as HTMLInputElement).files);
    };
    input.click();
  };

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setFileDragOver(false);
    processDroppedFiles(e.dataTransfer.files);
  };

  const handleFileDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setFileDragOver(true);
  };

  const handleFileDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setFileDragOver(false);
  };

  const handleOpenAttachment = (att: TaskAttachment) => {
    if (att.url) {
      window.open(att.url, '_blank');
    } else {
      toast.info('Файл недоступен для просмотра');
    }
  };

  const handleRemoveAttachment = async (attId: string) => {
    if (!canDeleteFiles || !window.confirm('Удалить вложение задачи?')) return;
    try {
      if (/^\d+$/.test(attId)) await filesApi.delete(attId);
      setAttachments(prev => prev.filter(a => a.id !== attId));
      if (!backendTaskId) saveTaskAttachments(t.id, attachments.filter(a => a.id !== attId));
      setProjectFiles(prev => prev.filter(file => String(file.id) !== attId));
      toast.success('Файл удалён');
    } catch {
      toast.error('Не удалось удалить файл');
    }
  };

  const handleDeadlineSelect = (date: Date | undefined) => {
    setDeadline(date);
    onDeadlineChange(t.id, date ? format(date, 'yyyy-MM-dd') : undefined);
    toast.success(date ? 'Дедлайн обновлён' : 'Дедлайн снят');
  };

  const handleAddComment = async () => {
    const targetId = projectId || taskDiscussionId;
    if (!commentText.trim() || !targetId || !role || sendingComment) return;
    setSendingComment(true);
    try {
      const saved = await commentsApi.create({
        entity_type: projectId ? 'project' : 'task',
        entity_id: targetId,
        author_name: ROLE_LABELS[role],
        author_role: role,
        task_title: t.title,
        text: commentText.trim(),
      });
      setProjectComments(prev => [...prev, {
        id: String(saved.id),
        author_name: saved.author_name || ROLE_LABELS[role],
        text: saved.text || commentText.trim(),
        created_at: saved.created_at || new Date().toISOString(),
        task_id: saved.task_id || t.id,
        task_title: saved.task_title || t.title,
      }]);
      setCommentText(value => value === commentText ? '' : value);
    } catch {
      toast.error('Не удалось сохранить комментарий');
    } finally {
      setSendingComment(false);
    }
  };

  const handleCommentKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleAddComment();
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-[520px] flex flex-col p-0 gap-0">
        <div className="px-5 pt-5 pb-4 border-b border-border shrink-0">
          <div className="flex items-center gap-2 mb-2">
            <span className={cn('status-chip', prio.className)}>{prio.label}</span>
            {t.source === 'manual' && <Badge variant="outline" className="text-xs">Ручная</Badge>}
          </div>
          <h2 className="typo-h3 mb-1">{t.title}</h2>
          {monthlyId && isAssignedContractTask(t) ? (
            <a className="typo-descriptor font-medium text-primary hover:underline"
              href={`/monthly?monthly=${encodeURIComponent(monthlyId)}`}
              onClick={(event) => {
                if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onOpenChange(false);
                void navigate(event.currentTarget.getAttribute('href')!);
              }}>Открыть договор ТО</a>
          ) : <p className="typo-descriptor">
            Проект:{' '}
            {canAccessProject ? (
              <button
                onClick={() => {
                  onOpenChange(false);
                  if (onOpenProject) setTimeout(() => onOpenProject(t.project_id), 300);
                }}
                className="text-primary font-medium hover:underline underline-offset-2 transition-colors"
              >
                {t.project_title}
              </button>
            ) : (
              <span className="text-foreground font-medium">{t.project_title}</span>
            )}
          </p>}
          {t.scheduledDate && (
            <div className="flex items-center gap-1 mt-1 typo-descriptor">
              <CalendarDays size={14} />
              <span>Запланировано: {format(new Date(t.scheduledDate), 'd MMMM yyyy', { locale: ru })}</span>
            </div>
          )}
          {t.deadline && (
            <div className={cn('flex items-center gap-1 mt-1 typo-descriptor', isDeadlineOverdue ? 'text-status-error' : 'text-muted-foreground')}>
              <CalendarDays size={14} />
              <span>Дедлайн: {format(taskDeadline(t.deadline), 'd MMMM yyyy', { locale: ru })}</span>
            </div>
          )}

        </div>

        <Tabs defaultValue="task" className="flex-1 flex flex-col min-h-0">
          <div className="px-5 pt-3 shrink-0">
            <TabsList className="w-full grid grid-cols-2 h-9">
              <TabsTrigger value="task" className="gap-1.5 text-sm">
                <Briefcase size={14} /> Задача
              </TabsTrigger>
              <TabsTrigger value="project" className="gap-1.5 text-sm">
                <Building2 size={14} /> О проекте
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            <TabsContent value="task" className="mt-0 space-y-6">


              {/* Special interactive block: assign installer (task at2e) */}
              {t.id.endsWith('-at2e') && project && (
                <InstallerPickerBlock
                  project={project}
                  onAssigned={() => {
                    onProjectChange?.();
                    onOpenChange(false);
                  }}
                />
              )}
              <div className="rounded-lg border border-border p-3 space-y-2 text-sm">
                <div><span className="text-muted-foreground">Этап:</span> <span className="text-foreground">{COLUMN_LABELS[t.stage] || t.stage}</span></div>
                <div><span className="text-muted-foreground">Исполнитель:</span> <span className="text-foreground">{isAssignedContractTask(t) ? t.assignee_name || t.assignee_role : t.assignee_role}</span></div>
                <div><span className="text-muted-foreground">Источник:</span> <span className="text-foreground">{t.source === 'auto' ? 'Бизнес-процесс' : 'Ручная задача'}</span></div>
                {t.created_by && <div><span className="text-muted-foreground">Создал:</span> <span className="text-foreground">{t.created_by}</span></div>}
                {!isAssignedContractTask(t) && <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-muted-foreground">Дедлайн:</span>
                  <div className="flex items-center gap-2">
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          className={cn('h-8 justify-start text-left font-normal', !deadline && 'text-muted-foreground')}
                        >
                          <CalendarDays size={14} className="mr-2" />
                          {deadline ? format(deadline, 'd MMMM yyyy', { locale: ru }) : 'Установить'}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="end">
                        <Calendar
                          mode="single"
                          selected={deadline}
                          onSelect={handleDeadlineSelect}
                          initialFocus
                          className={cn('p-3 pointer-events-auto')}
                        />
                      </PopoverContent>
                    </Popover>
                    {deadline && (
                      <Button variant="ghost" size="sm" className="h-8 px-2" onClick={() => handleDeadlineSelect(undefined)}>
                        Снять
                      </Button>
                    )}
                  </div>
                </div>}
              </div>

              {/* Описание задачи */}
              {t.description && (
                <div className="mb-4">
                  <h4 className="typo-section-label mb-2">Описание</h4>
                  <p className="text-sm text-muted-foreground whitespace-pre-line">{t.description}</p>
                </div>
              )}

              {/* Subtasks */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="typo-section-label">Подзадачи ({t.subtasks.filter(s => s.done).length}/{t.subtasks.length})</h4>
                </div>

                {t.subtasks.length > 0 && (
                  <div className="space-y-2 mb-3">
                    {t.subtasks.map(st => (
                      <label key={st.id} className={cn(
                        'flex items-center gap-2.5 py-2 px-2.5 rounded-lg border cursor-pointer transition-colors group',
                        st.done ? 'border-border/50 bg-transparent' : 'border-border bg-card hover:bg-accent/50',
                      )}>
                        <Checkbox checked={st.done} onCheckedChange={() => onSubtaskToggle(t.id, st.id)} />
                        <span className={cn('text-sm flex-1', st.done && 'text-muted-foreground line-through')}>{st.title}</span>
                        <button
                          type="button"
                          onClick={(e) => { e.preventDefault(); e.stopPropagation(); onSubtaskDelete(t.id, st.id); }}
                          className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"
                        >
                          <X size={14} />
                        </button>
                      </label>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <Input
                    placeholder="Новая подзадача…"
                    value={newSubtaskTitle}
                    onChange={e => setNewSubtaskTitle(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && newSubtaskTitle.trim()) {
                        const sub: ProjectSubTask = { id: `sub-${Date.now()}`, title: newSubtaskTitle.trim(), done: false };
                        onSubtaskAdd(t.id, sub);
                        setNewSubtaskTitle('');
                      }
                    }}
                    className="h-9 text-sm"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 shrink-0 gap-1"
                    disabled={!newSubtaskTitle.trim()}
                    onClick={() => {
                      if (!newSubtaskTitle.trim()) return;
                      const sub: ProjectSubTask = { id: `sub-${Date.now()}`, title: newSubtaskTitle.trim(), done: false };
                      onSubtaskAdd(t.id, sub);
                      setNewSubtaskTitle('');
                    }}
                  >
                    <Plus size={14} />
                    Добавить
                  </Button>
                </div>

                {/* Status transition button */}
                <div className="mt-4 flex items-center gap-2">
                  {bt.boardStatus !== 'done' && (
                    <Button
                      type="button"
                      onClick={() => onStatusChange(bt, bt.boardStatus === 'queue' ? 'in_progress' : 'done')}
                      className="bg-status-success text-white hover:bg-status-success/90 gap-1.5"
                    >
                      <CheckCircle2 size={16} />
                      {bt.boardStatus === 'queue' ? 'Взять в работу' : 'Завершить задачу'}
                    </Button>
                  )}
                  {bt.boardStatus === 'done' && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => onStatusChange(bt, 'in_progress')}
                      className="gap-1.5"
                    >
                      Вернуть в работу
                    </Button>
                  )}
                </div>
              </div>

              {/* Attachments */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="typo-section-label flex items-center gap-1.5">
                    <Paperclip size={14} />
                    {t.attachment_label || 'Документы'}
                  </h4>
                  <Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={handleFileUpload}>
                    <Upload size={14} />
                    Загрузить
                  </Button>
                </div>

                {t.attachment_hint && (
                  <div className="mb-3 p-3 rounded-lg bg-accent/50 border border-border">
                    <p className="text-sm text-foreground leading-relaxed">{t.attachment_hint}</p>
                  </div>
                )}

                {attachments.length > 0 ? (
                  <div
                    className={cn("space-y-3 p-2 rounded-lg border-2 border-dashed transition-colors", fileDragOver ? "border-primary bg-primary/5" : "border-transparent")}
                    onDrop={handleFileDrop}
                    onDragOver={handleFileDragOver}
                    onDragLeave={handleFileDragLeave}
                  >
                    {(() => {
                      const nonImages = attachments.filter(a => !isImageName(a.name));
                      const images = attachments.filter(a => isImageName(a.name));
                      return (
                        <>
                          {nonImages.length > 0 && (
                            <div className="space-y-1.5">
                              {nonImages.map(att => (
                                <div
                                  key={att.id}
                                  className="flex items-center gap-2.5 py-2 px-3 rounded-lg border border-border bg-card group cursor-pointer hover:bg-accent/30 transition-colors"
                                  onClick={() => handleOpenAttachment(att)}
                                >
                                  <FileText size={16} className="text-muted-foreground shrink-0" />
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm text-foreground truncate">{att.name}</p>
                                    <p className="text-xs text-muted-foreground">
                                      {formatFileSize(att.size)} · {format(new Date(att.uploaded_at), 'd MMM yyyy, HH:mm', { locale: ru })}
                                    </p>
                                  </div>
                                  <ExternalLink size={14} className="text-muted-foreground shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                                  {canDeleteFiles && <button type="button" aria-label="Удалить вложение"
                                    onClick={(e) => { e.stopPropagation(); handleRemoveAttachment(att.id); }}
                                    className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-status-error"
                                  >
                                    <Trash2 size={14} />
                                  </button>}
                                </div>
                              ))}
                            </div>
                          )}
                          {images.length > 0 && (
                            <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-2">
                              {images.map(att => (
                                <div
                                  key={att.id}
                                  className="group relative aspect-square rounded-lg overflow-hidden bg-muted border border-border hover:border-primary/50 transition-colors cursor-pointer"
                                  title={att.name}
                                  onClick={() => att.url && setImagePreviewUrl(att.url)}
                                >
                                  {att.url ? (
                                    <img src={att.url} alt={att.name} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center text-muted-foreground"><FileText size={20} /></div>
                                  )}
                                  {canDeleteFiles && <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); handleRemoveAttachment(att.id); }}
                                    className="absolute top-1 right-1 p-1 rounded-md bg-background/80 text-muted-foreground hover:text-status-error opacity-0 group-hover:opacity-100 transition-opacity"
                                    title="Удалить"
                                  >
                                    <Trash2 size={14} />
                                  </button>}
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                ) : (
                  <div
                    className={cn(
                      "flex flex-col items-center py-6 text-center border-2 border-dashed rounded-lg transition-colors cursor-pointer",
                      fileDragOver ? "border-primary bg-primary/5" : "border-border"
                    )}
                    onClick={handleFileUpload}
                    onDrop={handleFileDrop}
                    onDragOver={handleFileDragOver}
                    onDragLeave={handleFileDragLeave}
                  >
                    <Upload size={24} className={cn("mb-2", fileDragOver ? "text-primary" : "text-muted-foreground")} />
                    <p className="text-sm text-muted-foreground">Перетащите файлы сюда</p>
                    <p className="text-xs text-muted-foreground mt-0.5">или нажмите для выбора</p>
                  </div>
                )}
              </div>

              {/* Unified project/task comments */}
              <div>
                <p className="typo-section-label mb-3">Комментарии ({projectComments.length})</p>

                {projectComments.length > 0 ? (
                  <div className="flex flex-col gap-2 mb-3 max-h-[300px] overflow-y-auto">
                    {projectComments.map((c) => (
                      <div key={c.id} className="rounded-lg bg-muted/50 px-3 py-2">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="typo-descriptor font-medium text-foreground">{c.author_name}</span>
                          <span className="typo-descriptor text-muted-foreground shrink-0">
                            {format(new Date(c.created_at.includes('T') ? c.created_at : `${c.created_at.replace(' ', 'T')}Z`), 'd MMM, HH:mm', { locale: ru })}
                          </span>
                        </div>
                        <p className="typo-descriptor text-foreground whitespace-pre-wrap">{c.text}</p>
                        {(c.task_title || c.task_id) && (
                          <p className="typo-descriptor mt-1.5 text-primary font-medium">
                            📌 {c.task_title ? `«${c.task_title}»` : `Задача #${c.task_id}`}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground mb-3">Нет комментариев</p>
                )}

                <div className="flex gap-2">
                  <Textarea
                    placeholder="Написать комментарий..."
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    onKeyDown={handleCommentKeyDown}
                    className="min-h-[40px] max-h-[100px] resize-none text-sm"
                    rows={1}
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    className={cn('shrink-0 h-10 w-10', commentText.trim() && 'text-primary')}
                    aria-label="Отправить комментарий"
                    disabled={!commentText.trim() || sendingComment || (!project && !taskDiscussionId)}
                    onClick={handleAddComment}
                  >
                    <Send size={16} />
                  </Button>
                </div>
              </div>
            </TabsContent>

            {/* ── Project Info Tab ── */}
            <TabsContent value="project" className="mt-0 space-y-6">
              {/* Связанные сущности */}
              {(relatedObject || monthlyProject) && (
                <div>
                  <h4 className="typo-section-label mb-3">Связанные сущности</h4>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {relatedObject && (
                      <button
                        onClick={() => { onOpenChange(false); setTimeout(() => openObjectPassport({ id: relatedObject.id }), 300); }}
                        className="text-left rounded-lg border border-border bg-background p-3 hover:bg-muted/50 transition-colors group"
                      >
                        <div className="flex items-center gap-2 typo-descriptor">
                          <Building2 size={13} className="shrink-0" />
                          <span>Паспорт объекта</span>
                        </div>
                        <p className="mt-1 text-sm font-medium text-foreground truncate group-hover:underline underline-offset-2">
                          {relatedObject.address}
                        </p>
                        <p className="text-muted-foreground text-xs truncate">
                          {OBJECT_STATUS_LABELS[relatedObject.status]}
                        </p>
                      </button>
                    )}
                    {project && (
                      <div className="rounded-lg border border-border bg-background p-3">
                        <div className="flex items-center gap-2 typo-descriptor">
                          <Briefcase size={13} className="shrink-0" />
                          <span>Проект</span>
                        </div>
                        <p className="mt-1 text-sm font-medium text-foreground truncate">{project.request_number}</p>
                        <p className="text-muted-foreground text-xs truncate">{COLUMN_LABELS[project.column]}</p>
                      </div>
                    )}
                    {monthlyProject && (
                      <button
                        onClick={() => { onOpenChange(false); navigate(`/monthly?monthlyProject=${monthlyProject.id}`); }}
                        className="text-left rounded-lg border border-border bg-background p-3 hover:bg-muted/50 transition-colors group"
                      >
                        <div className="flex items-center gap-2 typo-descriptor">
                          <Wrench size={13} className="shrink-0" />
                          <span>Договор ТО</span>
                        </div>
                        <p className="mt-1 text-sm font-medium text-foreground truncate group-hover:underline underline-offset-2">
                          {monthlyProject.title}
                        </p>
                        <p className="text-muted-foreground text-xs truncate">{monthlyStageLabel(monthlyProject.status)}</p>
                      </button>
                    )}
                  </div>

                </div>
              )}

              {project ? (
                <>
                  {/* Client info */}
                  <div>
                    <h4 className="typo-section-label mb-3">Контакты заказчика</h4>
                    <div className="rounded-lg border border-border p-3 space-y-2 text-sm">
                      <div className="flex items-center gap-2">
                        <Users size={14} className="text-muted-foreground shrink-0" />
                        <span className="text-foreground">{project.client_name}</span>
                      </div>
                      {project.client_phone && (
                        <div className="flex items-center gap-2">
                          <Phone size={14} className="text-muted-foreground shrink-0" />
                          <a href={`tel:${project.client_phone}`} className="text-primary hover:underline">{project.client_phone}</a>
                        </div>
                      )}
                      {project.client_email && (
                        <div className="flex items-center gap-2">
                          <Mail size={14} className="text-muted-foreground shrink-0" />
                          <a href={`mailto:${project.client_email}`} className="text-primary hover:underline">{project.client_email}</a>
                        </div>
                      )}
                      {project.address && (
                        <div className="flex items-center gap-2">
                          <MapPin size={14} className="text-muted-foreground shrink-0" />
                          <span className="text-foreground">{project.address}</span>
                        </div>
                      )}
                      {project.client_comment && (
                        <div className="pt-1 border-t border-border mt-1">
                          <p className="text-muted-foreground text-xs mb-0.5">Комментарий клиента:</p>
                          <p className="text-foreground">{project.client_comment}</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Project details */}
                  <div>
                    <h4 className="typo-section-label mb-3">О проекте</h4>
                    <div className="rounded-lg border border-border p-3 space-y-2 text-sm">
                      <div><span className="text-muted-foreground">Номер заявки:</span> <span className="text-foreground">{project.request_number}</span></div>
                      <div><span className="text-muted-foreground">Этап:</span> <span className="text-foreground">{COLUMN_LABELS[project.column]}</span></div>
                      <div><span className="text-muted-foreground">Создан:</span> <span className="text-foreground">{format(new Date(project.created_at), 'd MMMM yyyy', { locale: ru })}</span></div>
                      {project.deadline && (
                        <div><span className="text-muted-foreground">Дедлайн проекта:</span> <span className="text-foreground">{format(new Date(project.deadline), 'd MMMM yyyy', { locale: ru })}</span></div>
                      )}
                    </div>
                  </div>

                  {/* Questionnaire data */}
                  {project.sales.questionnaire_data && (() => {
                    const q = project.sales.questionnaire_data!;
                    const PROJECT_TYPE_LABELS: Record<ProjectWorkType, string> = {
                      montazh_bao: 'Монтаж БАО', montazh_ktso: 'Монтаж КТСО', montazh_rspi: 'Монтаж РСПИ',
                      montazh_tandem: 'Монтаж Тандем', montazh_oso: 'Монтаж ОСО', montazh_soue: 'Монтаж СОУЭ',
                      montazh_sps: 'Монтаж СПС', proekt_rso: 'Проект РСО', proekt_rspi: 'Проект РСПИ',
                      proekt_sps: 'Проект СПС', proekt_soue: 'Проект СОУЭ', proekt_oso: 'Проект ОСО',
                      dodelka_bao: 'Доделка БАО', dodelka_ktso: 'Доделка КТСО', dodelka_rspi: 'Доделка РСПИ',
                      dodelka_tandem: 'Доделка Тандем', dodelka_soue: 'Доделка СОУЭ', dodelka_oso: 'Доделка ОСО',
                      dodelka_sps: 'Доделка СПС', to_bao: 'ТО БАО', to_ktso: 'ТО КТСО', to_rspi: 'ТО РСПИ',
                      kanal_1_bao: 'Канал 1 БАО', kanal_2_bao: 'Канал 2 БАО', kanal_tandem: 'Канал Тандем',
                      montazh_bao_kanal_3: 'Монтаж БАО канал 3', otdelnaya_postavka: 'Отдельная поставка', other: 'Другое',
                    };
                    const boolLabel = (v: boolean) => v ? 'Да' : 'Нет';
                    const questionnaireSites = q.sites_data?.length
                      ? q.sites_data.map(siteData => {
                        const projectSite = project.sites?.find(site => site.id === siteData.site_id);
                        const rawSite = siteData as NonNullable<QuestionnaireData['sites_data']>[number] & { address?: string; object_id?: string; systems?: string[]; object_type?: string };
                        return {
                          id: siteData.site_id,
                          address: rawSite.address || projectSite?.address || '',
                          object_id: rawSite.object_id || projectSite?.object_id,
                          systems: Array.isArray(rawSite.systems)
                            ? rawSite.systems
                            : Array.isArray(projectSite?.systems) ? projectSite.systems : [],
                          object_type: rawSite.object_type || projectSite?.object_type,
                          data: siteData,
                        };
                      })
                      : (project.sites?.length ? project.sites.map(site => ({ ...site, data: q.sites_data?.find(item => item.site_id === site.id) })) : [{
                        id: 'legacy-site', address: q.object_address || '', systems: [], object_type: undefined, data: undefined,
                      }]);
                    return (
                      <div>
                        <h4 className="typo-section-label mb-3">АНКЕТА-ОПРОСНИК</h4>
                        <div className="rounded-lg border border-border p-3 space-y-4 text-sm">
                          {/* Shared contact data */}
                          {(q.full_name || q.inn || q.contact_email || q.contact_phone) && (
                            <div className="space-y-1.5">
                              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Контактное лицо</p>
                              {q.full_name && <div><span className="text-muted-foreground">ФИО:</span> <span className="text-foreground">{q.full_name}</span></div>}
                              {q.inn && <div><span className="text-muted-foreground">ИНН:</span> <span className="text-foreground">{q.inn}</span></div>}
                              {q.contact_email && <div><span className="text-muted-foreground">Email:</span> <span className="text-foreground">{q.contact_email}</span></div>}
                              {q.contact_phone && <div><span className="text-muted-foreground">Телефон:</span> <span className="text-foreground">{q.contact_phone}</span></div>}
                            </div>
                          )}
                          {/* Objects */}
                          <div className="space-y-3" data-testid="questionnaire-addresses-summary">
                            <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Объекты и адреса</p>
                              <span className="rounded-full bg-muted px-2 py-1 text-xs font-medium text-foreground">Адресов: {questionnaireSites.length}</span>
                            </div>
                            {questionnaireSites.map((site, index) => {
                              const siteData = site.data;
                              const object = site.object_id ? objectsApi.get(site.object_id) : undefined;
                              const btiFile = object?.attachments.find(file => file.category === 'bti_plans');
                              return (
                                <section key={site.id} data-testid={`questionnaire-address-${index + 1}`} className="rounded-md border border-border p-3 space-y-1.5">
                                  <p className="font-medium text-foreground">Объект {index + 1}{siteData?.object_name ? ` · ${siteData.object_name}` : ''}</p>
                                  <div><span className="text-muted-foreground">Адрес объекта:</span> <span className="text-foreground">{site.address || 'Не указан'}</span></div>
                                  <div><span className="text-muted-foreground">Тип:</span> <span className="text-foreground">{QUESTIONNAIRE_OBJECT_TYPES[site.object_type || ''] || 'Не указан'}</span></div>
                                  <div><span className="text-muted-foreground">Статус:</span> <span className="text-foreground">{siteData?.object_status === 'construction' ? 'Строительство' : 'Действующий'}</span></div>
                                  <div><span className="text-muted-foreground">Системы:</span> <span className="text-foreground">{(Array.isArray(site.systems) ? site.systems : []).length ? (Array.isArray(site.systems) ? site.systems : []).map(system => QUESTIONNAIRE_SYSTEM_LABELS[system] || system).join(', ') : 'Не указаны'}</span></div>
                                  <div><span className="text-muted-foreground">План БТИ:</span> <span className={btiFile ? 'text-emerald-700' : siteData?.bti_plan_uploaded ? 'text-amber-700' : 'text-foreground'}>{btiFile ? `Загружен — ${btiFile.name}` : siteData?.bti_plan_uploaded ? 'Отмечен в старой анкете, файл не найден' : site.object_id ? 'Не загружен' : 'Нет связи с паспортом объекта'}</span></div>
                                  <div><span className="text-muted-foreground">Обследование:</span> <span className="text-foreground">{boolLabel(q.needs_survey)}{q.survey_stage ? ` (${q.survey_stage === 'before_cp' ? 'до КП' : 'после КП'})` : ''}</span></div>
                                </section>
                              );
                            })}
                          </div>

                          {/* Shared technical answers */}
                          <div className="space-y-1.5 pt-2 border-t border-border" data-testid="questionnaire-common-details">
                            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Общие сведения о проекте</p>
                            <div><span className="text-muted-foreground">ТУ/ТТ:</span> <span className="text-foreground">{boolLabel(q.has_tu_tt)}</span></div>
                            <div><span className="text-muted-foreground">Проект РСО/ОСПИ:</span> <span className="text-foreground">{boolLabel(q.has_project_rso_ospi)}</span></div>
                            <div><span className="text-muted-foreground">Проект пож. безопасности:</span> <span className="text-foreground">{boolLabel(q.has_fire_safety_project)}</span></div>
                            <div><span className="text-muted-foreground">СОУЭ:</span> <span className="text-foreground">{boolLabel(q.has_voice_alert_system)}</span></div>
                            <div><span className="text-muted-foreground">СПС:</span> <span className="text-foreground">{boolLabel(q.has_fire_alarm_sps)}</span></div>
                            <div><span className="text-muted-foreground">РСПИ (1 канал):</span> <span className="text-foreground">{boolLabel(q.has_rspi_one_channel)}</span></div>
                          </div>

                          {/* Work types */}
                          {q.project_types.length > 0 && (
                            <div className="space-y-1.5 pt-2 border-t border-border" data-testid="questionnaire-work-types">
                              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Виды работ</p>
                              <div className="flex flex-wrap gap-1">
                                {q.project_types.map(t => (
                                  <Badge key={t} variant="outline" className="text-xs">{PROJECT_TYPE_LABELS[t]}</Badge>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Agent info */}
                          {q.lead_source_info && (
                            <div className="space-y-1.5 pt-2 border-t border-border">
                              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Источник</p>
                              <div className="text-foreground">{q.lead_source_info}</div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Project attachments */}
                  <div>
                    <h4 className="typo-section-label mb-3 flex items-center gap-1.5">
                      <Paperclip size={14} />
                      Файлы проекта ({projectFiles.length})
                    </h4>
                    {projectFiles.length > 0 ? (
                      <div className="space-y-1.5">
                        {projectFiles.map((f) => {
                          const fileUrl = resolveBackendAssetUrl(f.path) || '#';
                          return (
                            <a
                              key={f.id}
                              href={fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-2.5 py-2 px-3 rounded-lg border border-border bg-card cursor-pointer hover:bg-accent/30 transition-colors"
                            >
                              <FileText size={16} className="text-muted-foreground shrink-0" />
                              <div className="flex-1 min-w-0">
                                <p className="text-sm text-foreground truncate">{f.original_name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {formatFileSize(f.size)}
                                  {f.created_at && ` · ${format(new Date(f.created_at), 'd MMM yyyy, HH:mm', { locale: ru })}`}
                                </p>
                              </div>
                              <ExternalLink size={14} className="text-muted-foreground shrink-0" />
                            </a>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">Нет прикреплённых файлов</p>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Информация о проекте недоступна</p>
              )}
            </TabsContent>
          </div>
        </Tabs>
      </SheetContent>
      <Dialog open={!!imagePreviewUrl} onOpenChange={(o) => !o && setImagePreviewUrl(null)}>
        <DialogContent className="max-w-5xl p-0 bg-transparent border-0 shadow-none">
          {imagePreviewUrl && (
            <img src={imagePreviewUrl} alt="preview" className="w-full h-auto max-h-[85vh] object-contain rounded-lg" />
          )}
        </DialogContent>
      </Dialog>
    </Sheet>
  );
}

// ── Create Task Modal (for directors) ──

function CreateTaskModal({ open, onOpenChange, projects, onCreateTask, onDuplicate }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projects: Project[];
  onCreateTask: (task: ProjectTask) => Promise<void>;
  onDuplicate: (error: unknown) => void;
}) {
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const [assigneeRole, setAssigneeRole] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [deadline, setDeadline] = useState<Date | undefined>(undefined);

  const ASSIGNEE_ROLES = ['Менеджер', 'Гл. менеджер', 'Инженер', 'Бухгалтер', 'Гл. бухгалтер', 'Снабжение', 'Проектировщик'];

  const handleSubmit = async () => {
    if (!title.trim() || !projectId || !assigneeRole) {
      toast.error('Заполните все обязательные поля');
      return;
    }
    const project = projects.find(p => p.id === projectId);
    if (!project) return;

    const newTask: ProjectTask = {
      id: `manual-${Date.now()}`,
      project_id: projectId,
      project_title: project.title,
      title,
      assignee_role: assigneeRole,
      status: 'todo',
      blocking: false,
      stage: project.column,
      created_at: new Date().toISOString(),
      completion_type: 'manual',
      source: 'manual',
      priority,
      subtasks: [],
      created_by: 'Директор',
      deadline: deadline ? format(deadline, 'yyyy-MM-dd') : undefined,
    };

    try {
      await onCreateTask(newTask);
    } catch (error) {
      if (error instanceof Error && error.message.includes('API 409')) onDuplicate(error);
      else toast.error('Не удалось создать задачу. Проверьте соединение и данные задачи.');
      return;
    }
    toast.success('Задача создана');
    setTitle('');
    setProjectId('');
    setAssigneeRole('');
    setPriority('medium');
    setDeadline(undefined);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>Новая задача</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div>
            <Label className="mb-1.5 block">Название задачи *</Label>
            <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Описание задачи…" />
          </div>
          <div>
            <Label className="mb-1.5 block">Проект *</Label>
            <Select value={projectId} onValueChange={setProjectId}>
              <SelectTrigger><SelectValue placeholder="Выберите проект" /></SelectTrigger>
              <SelectContent>
                {projects.map(p => (
                  <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="mb-1.5 block">Исполнитель (роль) *</Label>
            <Select value={assigneeRole} onValueChange={setAssigneeRole}>
              <SelectTrigger><SelectValue placeholder="Выберите роль" /></SelectTrigger>
              <SelectContent>
                {ASSIGNEE_ROLES.map(r => (
                  <SelectItem key={r} value={r}>{r}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="mb-1.5 block">Приоритет</Label>
            <Select value={priority} onValueChange={v => setPriority(v as TaskPriority)}>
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
                    !deadline && 'text-muted-foreground'
                  )}
                >
                  <CalendarDays size={14} className="mr-2" />
                  {deadline ? format(deadline, 'd MMMM yyyy', { locale: ru }) : 'Выберите дату'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={deadline}
                  onSelect={setDeadline}
                  initialFocus
                  className={cn("p-3 pointer-events-auto")}
                />
              </PopoverContent>
            </Popover>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Отмена</Button>
          <Button onClick={handleSubmit}>Создать</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Toolbar ──

function BoardToolbar({ filters, onFiltersChange, viewMode, onViewModeChange, totalCount, filteredCount, isManagement, uniqueRoles, onCreateTask }: {
  filters: BoardFilters;
  onFiltersChange: (f: BoardFilters) => void;
  viewMode: ViewMode;
  onViewModeChange: (v: ViewMode) => void;
  totalCount: number;
  filteredCount: number;
  isManagement: boolean;
  uniqueRoles: string[];
  onCreateTask: () => void;
}) {
  const [filterOpen, setFilterOpen] = useState(false);
  const activeCount = countActiveFilters(filters);
  const isFiltered = activeCount > 0 || filters.search;

  const update = (patch: Partial<BoardFilters>) => {
    onFiltersChange({ ...filters, ...patch });
  };

  return (
    <div className="flex flex-wrap items-center gap-2 px-4 md:px-6 pt-3 pb-3">
      <div className="relative flex-1 min-w-[180px] max-w-xs">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Поиск по задачам…"
          value={filters.search}
          onChange={e => update({ search: e.target.value })}
          className="pl-9 h-9"
        />
        {filters.search && (
          <button onClick={() => update({ search: '' })} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
            <X size={14} />
          </button>
        )}
      </div>

      {/* Фильтр по конкретному сотруднику (переход с дашборда) */}
      {filters.assigneeName && (
        <button
          onClick={() => update({ assigneeName: '' })}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md bg-primary/10 text-primary typo-descriptor"
        >
          <Users size={14} />
          {filters.assigneeName}
          <X size={12} />
        </button>
      )}

      {/* Role filter for management */}
      {isManagement && (
        <Select value={filters.assigneeRole} onValueChange={v => update({ assigneeRole: v === '_all' ? '' : v })}>
          <SelectTrigger className="h-9 w-[140px] sm:w-[180px]">
            <Users size={14} className="mr-1.5" />
            <SelectValue placeholder="Все сотрудники" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="_all">Все сотрудники</SelectItem>
            {uniqueRoles.map(r => (
              <SelectItem key={r} value={r}>{r}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {/* Priority filter */}
      <Popover open={filterOpen} onOpenChange={setFilterOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="h-9 gap-1.5">
            <SlidersHorizontal size={14} />
            <span>Фильтры</span>
            {activeCount > 0 && (
              <Badge variant="secondary" className="ml-0.5 h-5 px-1.5 text-xs rounded-full">{activeCount}</Badge>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-64 p-0" align="start">
          <div className="p-3 border-b border-border flex items-center justify-between">
            <span className="font-medium text-sm">Фильтры</span>
            {activeCount > 0 && (
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => onFiltersChange({ ...emptyFilters, search: filters.search })}>
                Сбросить
              </Button>
            )}
          </div>
          <div className="p-3 space-y-4 max-h-[300px] overflow-y-auto">
            <div>
              <Label className="typo-section-label text-xs mb-2 block">Приоритет</Label>
              <FilterCheckboxGroup
                items={['high', 'medium', 'low'] as PriorityFilter[]}
                selected={filters.priorities}
                onChange={v => update({ priorities: v })}
                labels={{ high: 'Высокий', medium: 'Средний', low: 'Низкий' }}
              />
            </div>
          </div>
        </PopoverContent>
      </Popover>

      {isFiltered && (
        <span className="typo-descriptor whitespace-nowrap">{filteredCount} из {totalCount}</span>
      )}
      {isFiltered && (
        <Button variant="ghost" size="sm" className="h-9 text-xs gap-1" onClick={() => onFiltersChange(emptyFilters)}>
          <X size={12} />Сбросить
        </Button>
      )}

      <div className="hidden lg:block flex-1" />

      {/* Create task button (management only) */}
      {isManagement && (
        <Button size="sm" className="h-9 gap-1.5" onClick={onCreateTask}>
          <Plus size={14} />
          <span className="hidden sm:inline">Новая задача</span>
        </Button>
      )}

      {/* View toggle */}
      <div className="flex items-center bg-muted rounded-lg p-0.5">
        <Button
          variant={viewMode === 'kanban' ? 'secondary' : 'ghost'}
          size="sm"
          className="h-8 gap-1.5 rounded-md"
          onClick={() => onViewModeChange('kanban')}
        >
          <Columns3 size={14} />
          <span className="text-xs">Доска</span>
        </Button>
        <Button
          variant={viewMode === 'schedule' ? 'secondary' : 'ghost'}
          size="sm"
          className="h-8 gap-1.5 rounded-md"
          onClick={() => onViewModeChange('schedule')}
        >
          <CalendarDays size={14} />
          <span className="text-xs">Расписание</span>
        </Button>
      </div>
    </div>
  );
}

// ── Main Board ──

export default function EngineerBoard() {
  const { role } = useRole();
  const navigate = useNavigate();
  const [allTasks, setAllTasks] = useState<BoardTask[]>([]);
  const [, setObjectsRevision] = useState(0);
  
  const [projects, setProjects] = useState<Project[]>([]);
  const [draggedTask, setDraggedTask] = useState<BoardTask | null>(null);
  const [selectedTask, setSelectedTask] = useState<BoardTask | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [filters, setFilters] = useState<BoardFilters>(emptyFilters);
  const [viewMode, setViewMode] = useState<ViewMode>('schedule');
  const [createModalOpen, setCreateModalOpen] = useState(false);

  useEffect(() => {
    void objectsApi.refresh();
    return subscribeObjects(() => setObjectsRevision(value => value + 1));
  }, []);

  const isManagement = role ? MANAGEMENT_ROLES.includes(role) : false;

  // Deep-link с дашборда: /tasks?assignee=ФИО&role=Роль в задаче
  const [searchParams, setSearchParams] = useSearchParams();
  const savingStatuses = useRef(new Set<string>());
  useEffect(() => {
    const assignee = searchParams.get('assignee');
    const roleInTask = searchParams.get('role');
    if (!assignee && !roleInTask) return;
    setFilters(prev => ({
      ...prev,
      assigneeName: assignee || '',
      assigneeRole: roleInTask || '',
    }));
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  // Load backend manual tasks + auto-generated tasks
  const loadAllTasks = useCallback(async () => {
    try {
      const requestedTask = searchParams.get('task');
      const [loadedProjects, initialTasks, monthlyProjects] = await Promise.all([
        projectsApi.getAll().catch(() => [] as Project[]),
        tasksApi.getAll({}),
        monthlyApi.refresh().catch(() => monthlyApi.list()),
      ]);
      const requestedRecord = requestedTask && /^\d+$/.test(requestedTask)
        && !initialTasks.some((task) => String(task.id) === requestedTask)
        ? await tasksApi.getById(requestedTask)
        : undefined;
      const backendTasks = requestedRecord ? [requestedRecord, ...initialTasks] : initialTasks;
      setProjects(loadedProjects);

      // Auto-generated tasks from project state
      const projectTasks = [
        ...generateAllProjectTasks(loadedProjects),
        ...generateMonthlyProjectTasks(monthlyProjects),
      ];
      const deadlineOverrides = getTaskDeadlineOverrides();

      // Map backend manual tasks to ProjectTask format
      const projectMap = new Map(loadedProjects.map((p: Project) => [String(p.id), p]));
      const monthlyMap = new Map(monthlyProjects.map((p) => [String(p.id), p]));
      const resolveTitle = (rawId: string | number): string => {
        const id = Number(rawId);
        if (Number.isFinite(id) && id >= 9_000_000) {
          const m = monthlyMap.get(String(id - 9_000_000));
          return m ? `ТО · ${m.title}` : `Договор ТО #${id - 9_000_000}`;
        }
        return projectMap.get(String(rawId))?.title || `Проект #${rawId}`;
      };
      const taskKey = (task: Pick<BackendTask, 'project_id' | 'stage' | 'title' | 'assignee_role'>) =>
        JSON.stringify([String(task.project_id), task.stage, task.title, task.assignee_role]);
      const generatedKeys = new Set(projectTasks.map(taskKey));
      // Some staff can see a persisted assignment without access to the project board.
      const backendManual = backendTasks
        .filter(task => task.is_manual || !generatedKeys.has(taskKey(task)))
        .map(task => toProjectTask(task, resolveTitle(task.project_id)));

      // A generated task becomes a backend task only when it is first used.
      // Keep the stable generated card as the visual source and attach the
      // backend id to it, instead of rendering a second card from the pool.
      const backendAuto = new Map(backendTasks.filter(t => !t.is_manual).map(t => [taskKey(t), t]));
      const materializedAuto = projectTasks.map((task) => {
        const backend = backendAuto.get(taskKey(task));
        return backend ? { ...task, _backendId: String(backend.id), status: backend.status } : task;
      });

      // Reconcile already completed survey tasks as well as newly completed ones.
      // This covers tasks completed before the project card learned this rule.
      const surveyTask = materializedAuto.find(task => task.id.endsWith('-at2b') || task.id === 'at2b');
      const surveyBackend = surveyTask && backendAuto.get(taskKey(surveyTask));
      if (surveyTask && surveyBackend?.status === 'done' && !projectMap.get(surveyTask.project_id)?.sales.survey_completed_at) {
        const surveyFiles = await filesApi.getByTask(Number(surveyBackend.id)).catch(() => []);
        const surveyProject = projectMap.get(surveyTask.project_id);
        if (surveyFiles.length > 0 && surveyProject) {
          const completedAt = new Date().toISOString();
          await projectsApi.update(surveyProject.id, {
            sales: { ...surveyProject.sales, survey_completed_at: completedAt },
          }).catch(error => console.warn('[EngineerBoard] Failed to reconcile survey completion', error));
          surveyProject.sales = { ...surveyProject.sales, survey_completed_at: completedAt };
          setProjects([...loadedProjects]);
        }
      }


      // Also load localStorage manual tasks as fallback
      let localManual: ProjectTask[] = [];
      const stored = localStorage.getItem('manual_tasks');
      if (stored) {
        try { localManual = JSON.parse(stored); } catch { /* ignore */ }
      }
      // Closed ordinary projects must not resurrect browser-only manual tasks.
      const closedProjectIds = new Set(
        loadedProjects
          .filter((project) => project.column === 'completed' || project.column === 'cancelled' || project.column === 'archived')
          .map((project) => String(project.id)),
      );
      const activeLocalManual = localManual.filter((task) => !closedProjectIds.has(String(task.project_id)));
      if (activeLocalManual.length !== localManual.length) {
        localStorage.setItem('manual_tasks', JSON.stringify(activeLocalManual));
      }
      localManual = activeLocalManual;

      const roleFilters = role ? ROLE_TASK_FILTER[role] : undefined;
      // Deduplicate by title+project_id (prefer backend)
      const seen = new Set(backendManual.map(t => `${t.project_id}:${t.title}`));
      let allManual = [...backendManual, ...localManual.filter(t => !seen.has(`${t.project_id}:${t.title}`))];

      const currentEmployeeId = getStoredUser()?.employee_id;
      allManual = allManual.filter(task => {
        if (!isAssignedContractTask(task)) return !roleFilters || roleFilters.includes(task.assignee_role);
        const backendId = task._backendId;
        // The server checks access even for a task opened directly from a contract.
        return task.assignee_employee_id === currentEmployeeId || role === 'admin'
          || (role && MANAGEMENT_ROLES.includes(role)) || (requestedTask && backendId === requestedTask);
      });

      const subtaskOverrides = getSubtaskOverrides();
      const statusOverrides = getTaskStatusOverrides();

      const combined = filterCancelledProjectTasks([...materializedAuto.filter(t => !roleFilters || roleFilters.includes(t.assignee_role)), ...allManual].map(task => {
        const hasDeadline = !isAssignedContractTask(task) && Object.prototype.hasOwnProperty.call(deadlineOverrides, task.id);
        const hasSubtasks = Object.prototype.hasOwnProperty.call(subtaskOverrides, task.id);
        const overrideStatus = task.source === 'manual' && task._backendId ? undefined : statusOverrides[task.id];
        return {
          ...task,
          status: overrideStatus || task.status,
          deadline: hasDeadline ? deadlineOverrides[task.id] ?? undefined : task.deadline,
          subtasks: hasSubtasks ? [...task.subtasks, ...subtaskOverrides[task.id]] : task.subtasks,
        };
      }), loadedProjects);

      // ФИО фактического исполнителя: роль задачи → слот команды проекта → сотрудник.
      // Для договоров ТО инженерные роли берём из инженера договора (как на дашборде).
      const projectById = new Map(loadedProjects.map((p: Project) => [String(p.id), p]));
      const monthlyByTaskProject = new Map(monthlyProjects.map(m => [`monthly:${m.id}`, m]));
      const resolveAssigneeName = (t: ProjectTask): string => {
        const slot = isInstallationTask(t) ? 'installation_team' : TASK_ROLE_TO_ASSIGNEE[t.assignee_role];
        const emp = slot ? projectById.get(String(t.project_id))?.assignees?.[slot] : undefined;
        const mp = monthlyByTaskProject.get(String(t.project_id));
        return t.assignee_name || emp?.name || (slot === 'engineer' ? mp?.engineer_name : undefined) || 'Не назначен';
      };

      const currentEmployeeName = getStoredUser()?.name;
      const assignedTasks = role === 'installation_team' && currentEmployeeName
        ? combined.filter(t => resolveAssigneeName(t) === currentEmployeeName)
        : combined;
      setAllTasks(assignedTasks.map(t => ({
        task: t,
        boardStatus: toBoardStatus(t.status),
        assigneeName: resolveAssigneeName(t),
      })));
      if (requestedTask) {
        const match = assignedTasks.find((task) => String(task.id) === requestedTask || String(task._backendId) === requestedTask);
        if (match) {
          setSelectedTask({ task: match, boardStatus: toBoardStatus(match.status), assigneeName: resolveAssigneeName(match) });
          setSheetOpen(true);
        } else {
          toast.error('Задача недоступна или больше не существует');
        }
      }
    } catch (e) {
      console.error('[EngineerBoard] Failed to load tasks', e);
    }
  }, [role, searchParams]);

  useEffect(() => {
    loadAllTasks();
  }, [loadAllTasks]);

  const filtered = useMemo(() => applyFilters(allTasks, filters), [allTasks, filters]);

  // Unique assignee roles for management filter
  const uniqueRoles = useMemo(() => {
    const roles = new Set(allTasks.map(bt => bt.task.assignee_role));
    return Array.from(roles).sort();
  }, [allTasks]);

  const syncSurveyCompletion = async (task: ProjectTask, status: TaskStatus) => {
    // Generated project tasks are prefixed with the project id; manual tasks
    // use the `manual-` prefix and must never drive survey state.
    const isSurveyTask = !task.id.startsWith('manual-')
      && (task.id.endsWith('-at2b') || task.id === 'at2b');
    if (!isSurveyTask || status !== 'done') return;

    const backendId = Number(task._backendId);
    const taskFiles = Number.isInteger(backendId) && backendId > 0
      ? await filesApi.getByTask(backendId).catch(() => [])
      : task.attachments || [];
    if (taskFiles.length === 0) return;

    const project = projects.find(candidate => String(candidate.id) === String(task.project_id));
    if (!project || project.sales.survey_completed_at) return;

    const completedAt = new Date().toISOString();
    try {
      await projectsApi.update(project.id, {
        sales: { ...project.sales, survey_completed_at: completedAt },
      });
      setProjects(prev => prev.map(candidate => String(candidate.id) === String(project.id)
        ? { ...candidate, sales: { ...candidate.sales, survey_completed_at: completedAt } }
        : candidate));
    } catch (error) {
      console.warn('[EngineerBoard] Failed to mark survey completed', error);
    }
  };

  const handleDragStart = (_e: React.DragEvent, bt: BoardTask) => {
    setDraggedTask(bt);
  };

  const handleDrop = (_e: React.DragEvent, targetStatus: BoardTaskStatus) => {
    if (draggedTask) void handleStatusChange(draggedTask, targetStatus);
    setDraggedTask(null);
  };

  const handleStatusChange = async (bt: BoardTask, targetStatus: BoardTaskStatus) => {
    if (bt.boardStatus === targetStatus) return;
    const newTaskStatus: TaskStatus = targetStatus === 'done' ? 'done' : targetStatus === 'in_progress' ? 'in_progress' : 'todo';
    const backendId = bt.task._backendId;
    const contractTask = isAssignedContractTask(bt.task);

    if (backendId) {
      if (savingStatuses.current.has(backendId)) return;
      savingStatuses.current.add(backendId);
      try {
        if (contractTask) await monthlyManualTasksApi.updateContractTaskStatus(backendId, newTaskStatus);
        else await tasksApi.update(backendId, { status: newTaskStatus });
      } catch {
        toast.error('Не удалось сохранить статус задачи');
        return;
      } finally {
        savingStatuses.current.delete(backendId);
      }
    }

    setAllTasks(prev => prev.map(b =>
      b.task.id === bt.task.id
        ? { ...b, boardStatus: targetStatus, task: { ...b.task, status: newTaskStatus } }
        : b
    ));
    setSelectedTask(prev => prev && prev.task.id === bt.task.id
      ? { ...prev, boardStatus: targetStatus, task: { ...prev.task, status: newTaskStatus } }
      : prev);

    if (!backendId || bt.task.source === 'auto') saveTaskStatusOverride(bt.task.id, newTaskStatus);
    if (!contractTask) void syncSurveyCompletion(bt.task, newTaskStatus);
    toast.success(`Задача перемещена в «${COLUMNS.find(c => c.key === targetStatus)?.label}»`);
  };

  const handleOpenTask = (bt: BoardTask) => {
    setSelectedTask(bt);
    setSheetOpen(true);
  };

  const handleSubtaskToggle = (taskId: string, subtaskId: string) => {
    setAllTasks(prev => prev.map(bt => {
      if (bt.task.id !== taskId) return bt;
      return {
        ...bt,
        task: {
          ...bt.task,
          subtasks: bt.task.subtasks.map(st => st.id === subtaskId ? { ...st, done: !st.done } : st),
        },
      };
    }));
    setSelectedTask(prev => {
      if (!prev || prev.task.id !== taskId) return prev;
      return {
        ...prev,
        task: {
          ...prev.task,
          subtasks: prev.task.subtasks.map(st => st.id === subtaskId ? { ...st, done: !st.done } : st),
        },
      };
    });
  };

  const handleCreateTask = async (task: ProjectTask) => {
    await tasksApi.create({
      project_id: Number(task.project_id),
      title: task.title.trim(),
      assignee_role: task.assignee_role,
      status: task.status,
      priority: task.priority,
      stage: task.stage,
      is_manual: true,
      created_by: getStoredUser()?.name || task.created_by,
      deadline: task.deadline,
    });
    await loadAllTasks();
  };

  const handleDuplicateTask = (error: unknown) => {
    const text = error instanceof Error ? error.message : '';
    const match = text.match(/\{.*\}$/s);
    let existingId: string | undefined;
    if (match) {
      try {
        existingId = String(JSON.parse(match[0]).existing_task?.id || '');
      } catch {
        // Keep the generic conflict message when a proxy altered the body.
      }
    }
    toast.error('Такая задача уже существует', {
      description: 'Откройте или используйте существующую задачу.',
      action: existingId ? {
        label: 'Открыть',
        onClick: () => navigate(`/tasks?task=${encodeURIComponent(existingId!)}`),
      } : undefined,
    });
  };

  const handleDeadlineChange = (taskId: string, deadline: string | undefined) => {
    setAllTasks(prev => prev.map(bt => (
      bt.task.id === taskId ? { ...bt, task: { ...bt.task, deadline } } : bt
    )));

    setSelectedTask(prev => (
      prev && prev.task.id === taskId ? { ...prev, task: { ...prev.task, deadline } } : prev
    ));

    // Also persist deadline override locally
    saveTaskDeadlineOverride(taskId, deadline);
  };

  const handleSubtaskAdd = (taskId: string, subtask: ProjectSubTask) => {
    const updateSubtasks = (subs: ProjectSubTask[]) => [...subs, subtask];

    setAllTasks(prev => prev.map(bt =>
      bt.task.id === taskId ? { ...bt, task: { ...bt.task, subtasks: updateSubtasks(bt.task.subtasks) } } : bt
    ));

    setSelectedTask(prev =>
      prev && prev.task.id === taskId ? { ...prev, task: { ...prev.task, subtasks: updateSubtasks(prev.task.subtasks) } } : prev
    );

    // Persist added subtasks
    const overrides = getSubtaskOverrides();
    const existing = overrides[taskId] || [];
    saveSubtaskOverrides(taskId, [...existing, subtask]);

    toast.success('Подзадача добавлена');
  };

  const handleSubtaskDelete = (taskId: string, subtaskId: string) => {
    const filterSubs = (subs: ProjectSubTask[]) => subs.filter(s => s.id !== subtaskId);

    setAllTasks(prev => prev.map(bt =>
      bt.task.id === taskId ? { ...bt, task: { ...bt.task, subtasks: filterSubs(bt.task.subtasks) } } : bt
    ));

    setSelectedTask(prev =>
      prev && prev.task.id === taskId ? { ...prev, task: { ...prev.task, subtasks: filterSubs(prev.task.subtasks) } } : prev
    );

    // Remove from persisted overrides too
    const overrides = getSubtaskOverrides();
    const existing = overrides[taskId] || [];
    const filtered = existing.filter(s => s.id !== subtaskId);
    saveSubtaskOverrides(taskId, filtered);

    toast.success('Подзадача удалена');
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="px-4 md:px-6 pt-4 pb-1">
        <p className="typo-descriptor">
          {isManagement
            ? `Все задачи сотрудников (${allTasks.length})`
            : `${allTasks.length} задач назначено`
          }
        </p>
      </div>

      <BoardToolbar
        filters={filters}
        onFiltersChange={setFilters}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        totalCount={allTasks.length}
        filteredCount={filtered.length}
        isManagement={isManagement}
        uniqueRoles={uniqueRoles}
        onCreateTask={() => setCreateModalOpen(true)}
      />

      {viewMode === 'kanban' ? (
        <div className="flex gap-3 px-3 md:px-4 pb-4 overflow-x-auto flex-1 min-h-0 overflow-y-hidden scrollbar-thin">
          {COLUMNS.map(col => (
            <BoardColumn
              key={col.key}
              colDef={col}
              tasks={filtered.filter(bt => bt.boardStatus === col.key)}
              onOpen={handleOpenTask}
              onDragStart={handleDragStart}
              onDrop={handleDrop}
            />
          ))}
        </div>
      ) : (
        <ScheduleView tasks={filtered} onOpen={handleOpenTask} />
      )}

      <TaskDetailSheet
        key={selectedTask?.task.id}
        bt={selectedTask}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        onSubtaskToggle={handleSubtaskToggle}
        onDeadlineChange={handleDeadlineChange}
        onSubtaskAdd={handleSubtaskAdd}
        onSubtaskDelete={handleSubtaskDelete}
        onStatusChange={handleStatusChange}
        projects={projects}
        onOpenProject={(projectId) => navigate(`/projects?project=${projectId}`)}
        onProjectChange={loadAllTasks}
      />

      {isManagement && (
        <CreateTaskModal
          open={createModalOpen}
          onOpenChange={setCreateModalOpen}
          projects={projects}
          onCreateTask={handleCreateTask}
          onDuplicate={handleDuplicateTask}
        />
      )}
    </div>
  );
}
