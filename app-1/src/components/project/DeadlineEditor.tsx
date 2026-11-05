import { useState } from 'react';
import { format, isPast, isToday, differenceInDays, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { CalendarIcon, ChevronDown, ChevronUp, AlertTriangle, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import type { Project, KanbanColumn, StageDeadlines } from '@/types/project';
import { COLUMN_LABELS } from '@/types/kanban-guards';

interface DeadlineEditorProps {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

const STAGE_ORDER: KanbanColumn[] = [
  'incoming', 'sales_quiz', 'cp_approval', 'supply',
  'installation', 'mounting', 'commissioning', 'handover_112', 'documents', 'maintenance',
];

function DeadlineStatus({ dateStr }: { dateStr?: string }) {
  if (!dateStr) return null;
  const date = parseISO(dateStr);
  const days = differenceInDays(date, new Date());

  if (isPast(date) && !isToday(date)) {
    return <span className="text-status-error typo-descriptor font-medium">просрочен</span>;
  }
  if (days <= 3) {
    return <span className="text-status-warning typo-descriptor font-medium">{days === 0 ? 'сегодня' : `${days} дн.`}</span>;
  }
  return null;
}

function DatePicker({ value, onChange, placeholder }: { value?: string; onChange: (v?: string) => void; placeholder: string }) {
  const date = value ? parseISO(value) : undefined;

  return (
    <div className="flex items-center gap-1 min-w-0">
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className={cn(
              'h-8 justify-start text-left font-normal gap-1.5 min-w-0',
              !date && 'text-muted-foreground',
              date && isPast(date) && !isToday(date) && 'border-status-error/50 text-status-error',
            )}
          >
            <CalendarIcon size={13} className="shrink-0" />
            {date ? format(date, 'd MMM yyyy', { locale: ru }) : <span className="truncate">{placeholder}</span>}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={date}
            onSelect={(d) => onChange(d ? format(d, 'yyyy-MM-dd') : undefined)}
            initialFocus
            className="p-3 pointer-events-auto"
          />
          {date && (
            <div className="px-3 pb-2">
              <Button variant="ghost" size="sm" className="w-full text-muted-foreground" onClick={() => onChange(undefined)}>
                Очистить
              </Button>
            </div>
          )}
        </PopoverContent>
      </Popover>
      {date && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
          aria-label="Очистить дату"
          title="Очистить дату"
          onClick={() => onChange(undefined)}
        >
          <X size={13} />
        </Button>
      )}
    </div>
  );
}

export function DeadlineEditor({ project, onProjectUpdate }: DeadlineEditorProps) {
  const [stagesOpen, setStagesOpen] = useState(false);
  const stageDeadlines = project.stage_deadlines || {};

  const handleProjectDeadline = (v?: string) => {
    // Пустая строка превращается в null на сервере: иначе PATCH без поля
    // оставит прежнюю дату проекта.
    onProjectUpdate?.({ deadline: v ?? '' });
  };

  const handleStageDeadline = (column: KanbanColumn, v?: string) => {
    const updated: StageDeadlines = { ...stageDeadlines };
    if (v) {
      updated[column] = v;
    } else {
      delete updated[column];
    }
    onProjectUpdate?.({ stage_deadlines: updated });
  };

  const hasOverdue = project.deadline && isPast(new Date(project.deadline)) && !isToday(new Date(project.deadline));
  const stageCount = Object.keys(stageDeadlines).length;

  return (
    <div className="px-5 py-3 border-b border-border bg-muted/30">
      {/* Project deadline */}
      <div className="flex items-center gap-3 mb-1">
        <div className="flex items-center gap-1.5 typo-descriptor text-muted-foreground shrink-0">
          {hasOverdue && <AlertTriangle size={13} className="text-status-error" />}
          <span className="font-medium">Дедлайн проекта</span>
        </div>
        <DatePicker value={project.deadline} onChange={handleProjectDeadline} placeholder="Не установлен" />
        <DeadlineStatus dateStr={project.deadline} />
      </div>

      {/* Stage deadlines collapsible */}
      <Collapsible open={stagesOpen} onOpenChange={setStagesOpen}>
        <CollapsibleTrigger asChild>
          <button className="flex items-center gap-1 typo-descriptor text-muted-foreground hover:text-foreground transition-colors mt-1">
            {stagesOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            <span>Дедлайны этапов</span>
            {stageCount > 0 && <span className="text-primary">({stageCount})</span>}
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="mt-2 space-y-1.5">
            {STAGE_ORDER.map((col) => (
              <div key={col} className="flex items-center gap-2">
                <span className={cn(
                  'typo-descriptor w-[180px] shrink-0 truncate',
                  col === project.column ? 'text-primary font-medium' : 'text-muted-foreground',
                )}>
                  {COLUMN_LABELS[col]}
                </span>
                <DatePicker
                  value={stageDeadlines[col]}
                  onChange={(v) => handleStageDeadline(col, v)}
                  placeholder="—"
                />
                <DeadlineStatus dateStr={stageDeadlines[col]} />
              </div>
            ))}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
