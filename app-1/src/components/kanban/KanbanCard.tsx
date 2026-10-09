import { useEffect, useState } from 'react';
import { Project, ProjectPriority } from '@/types/project';
import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';
import { MapPin, MessageSquare, CheckCircle2, Circle } from 'lucide-react';
import { generateStageTasks, ProjectTask } from '@/types/project-tasks';
import { tasksApi } from '@/services/api-extended';
import { getTaskStatusOverrides } from '@/services/task-status-overrides';

interface KanbanCardProps {
  project: Project;
  commentCount?: number;
  onOpen: (project: Project) => void;
  onDragStart: (e: React.DragEvent, project: Project) => void;
  onCommentClick?: (project: Project) => void;
}

const priorityColor: Record<ProjectPriority, string> = {
  low: 'bg-status-info',
  medium: 'bg-status-warning',
  high: 'bg-orange-500',
  critical: 'bg-status-error',
};

const PROGRESS_STAGES: Project['column'][] = [
  'incoming', 'sales_quiz', 'cp_approval', 'supply',
  'installation', 'mounting', 'commissioning', 'handover_112', 'documents', 'maintenance',
];

function buildStageTasks(project: Project, manualTasks: ProjectTask[]): ProjectTask[] {
  const overrides = getTaskStatusOverrides();
  const apply = (t: ProjectTask) => {
    const ov = overrides[t.id];
    return ov ? { ...t, status: ov } : t;
  };
  const auto = generateStageTasks(project).map(apply);
  const manual = manualTasks.filter(t => t.stage === project.column).map(apply);
  return [...auto, ...manual];
}

function getProgress(project: Project, stageTasks: ProjectTask[]): number {
  if (project.column === 'cancelled' || project.column === 'archived') return 0;
  if (project.column === 'completed') return 100;
  const idx = PROGRESS_STAGES.indexOf(project.column);
  if (idx < 0) return 0;
  const total = PROGRESS_STAGES.length;
  const stageRatio = stageTasks.length > 0
    ? stageTasks.filter(t => t.status === 'done').length / stageTasks.length
    : 0;
  return Math.round(((idx + stageRatio) / total) * 100);
}

function getActiveTask(stageTasks: ProjectTask[]): string | null {
  const inProgress = stageTasks.find(t => t.status === 'in_progress');
  if (inProgress) return inProgress.title;
  const todo = stageTasks.find(t => t.status === 'todo');
  return todo ? todo.title : null;
}

export function KanbanCard({ project, commentCount = 0, onOpen, onDragStart, onCommentClick }: KanbanCardProps) {
  const [manualTasks, setManualTasks] = useState<ProjectTask[]>([]);
  const [, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const backend = await tasksApi.getAll({ project_id: project.id, stage: project.column });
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
      } catch { /* ignore */ }
    };
    load();
    const handler = () => { setTick(x => x + 1); load(); };
    window.addEventListener('storage', handler);
    window.addEventListener('task-status-override-changed', handler);
    return () => {
      cancelled = true;
      window.removeEventListener('storage', handler);
      window.removeEventListener('task-status-override-changed', handler);
    };
  }, [project.id, project.column, project.title]);

  const isTerminal = project.column === 'completed' || project.column === 'cancelled' || project.column === 'archived';
  const stageTasks = buildStageTasks(project, manualTasks);
  const progress = getProgress(project, stageTasks);
  const activeTask = isTerminal ? null : getActiveTask(stageTasks);
  const taskStats = { done: stageTasks.filter(t => t.status === 'done').length, total: stageTasks.length };

  return (
    <motion.div
      layout
      draggable
      onDragStart={(e) => onDragStart(e as unknown as React.DragEvent, project)}
      onClick={() => onOpen(project)}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      className={cn(
        'bg-card rounded-xl border border-kanban-card-border cursor-grab active:cursor-grabbing',
        'hover:border-kanban-card-hover transition-colors select-none',
        'flex overflow-hidden'
      )}
    >
      {/* Priority color indicator — left stripe (hidden for terminal columns) */}
      {!isTerminal && <div className={cn('w-1 shrink-0 rounded-l-xl', priorityColor[project.priority])} />}

      <div className="flex-1 p-3.5 min-w-0">
        {/* Progress bar */}
        {!isTerminal && (
          <div className="w-full h-1 rounded-full bg-muted mb-3 overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {/* Title */}
        <h4 className="typo-text font-medium text-card-foreground leading-tight line-clamp-2 mb-1.5">
          {project.title}
        </h4>

        {/* Address */}
        <div className="flex items-center gap-1.5 typo-descriptor mb-3">
          <MapPin size={13} className="shrink-0" />
          <span className="truncate">{project.address}</span>
        </div>

        {project.aftercare.closure && (
          <div
            className={cn(
              'inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-1 mb-3 text-xs font-medium',
              project.aftercare.closure.future_cooperation === 'possible'
                ? 'bg-status-info-bg text-status-info'
                : 'bg-muted text-muted-foreground',
            )}
            title={project.aftercare.closure.reason}
          >
            {project.aftercare.closure.future_cooperation === 'possible' ? (
              <>
                <span>Связаться позже</span>
                {project.aftercare.closure.follow_up_date && <span>· {project.aftercare.closure.follow_up_date}</span>}
              </>
            ) : (
              <span>Архив · не связываться</span>
            )}
          </div>
        )}

        {/* Active task indicator */}
        {activeTask && (
          <div className="flex items-center gap-1.5 mb-3 px-2 py-1.5 rounded-lg bg-muted/60">
            <Circle size={8} className="text-primary shrink-0 fill-primary" />
            <span className="typo-descriptor text-muted-foreground truncate">{activeTask}</span>
          </div>
        )}

        {/* Footer: comments + task stats + avatar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            {/* Comments count */}
            <button
              className="flex items-center gap-1 typo-descriptor text-muted-foreground hover:text-primary transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                onCommentClick?.(project);
              }}
            >
              <MessageSquare size={13} />
              <span>{commentCount}</span>
            </button>
            {/* Task progress */}
            {!isTerminal && (
              <div className="flex items-center gap-1 typo-descriptor text-muted-foreground">
                <CheckCircle2 size={13} />
                <span>{taskStats.done}/{taskStats.total}</span>
              </div>
            )}
          </div>

          {(project.assignees.head_manager || project.assignees.object_manager) && (
            <div className="w-7 h-7 rounded-full bg-accent flex items-center justify-center font-medium text-accent-foreground shrink-0" style={{ fontSize: '14px' }}>
              {(project.assignees.head_manager || project.assignees.object_manager)!.name.split(' ').map(n => n[0]).join('')}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
