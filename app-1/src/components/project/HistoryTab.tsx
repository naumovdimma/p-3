import { useState, useEffect } from 'react';
import { Project, KanbanColumn, CP_KIND_LABELS, CP_OUTCOME_LABELS, CPApprovalOutcome } from '@/types/project';
import { COLUMN_LABELS } from '@/types/kanban-guards';
import { Badge } from '@/components/ui/badge';
import { timelineApi } from '@/services/api';
import {
  FileText, Camera, Video, Link2, CheckSquare, ArrowRight,
  User, Clock, Loader2, Calculator, FileCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type EventType = 'file' | 'photo' | 'video' | 'link' | 'task' | 'stage_move' | 'cp_version' | 'cp_outcome';

interface HistoryEvent {
  id: string;
  type: EventType;
  title: string;
  detail?: string;
  url?: string;
  user: string;
  timestamp: string;
  fromStage?: string;
  toStage?: string;
  outcome?: CPApprovalOutcome;
}

const EVENT_ICONS: Record<EventType, { icon: typeof FileText; color: string }> = {
  file: { icon: FileText, color: 'text-primary bg-primary/10' },
  photo: { icon: Camera, color: 'text-status-info bg-status-info-bg' },
  video: { icon: Video, color: 'text-status-warning bg-status-warning-bg' },
  link: { icon: Link2, color: 'text-accent-foreground bg-accent' },
  task: { icon: CheckSquare, color: 'text-status-success bg-status-success/10' },
  stage_move: { icon: ArrowRight, color: 'text-primary bg-primary/10' },
  cp_version: { icon: Calculator, color: 'text-primary bg-primary/10' },
  cp_outcome: { icon: FileCheck, color: 'text-status-success bg-status-success/10' },
};

const OUTCOME_STYLE: Record<CPApprovalOutcome, string> = {
  pending: 'bg-muted text-muted-foreground border-border',
  approved: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  revision: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
  rejected: 'bg-destructive/10 text-destructive border-destructive/20',
};

function classifyAction(action: string): EventType {
  if (action.includes('Перемещён') || action.includes('создан') || action.includes('закрыт')) return 'stage_move';
  if (action.includes('фото') || action.includes('Фото')) return 'photo';
  if (action.includes('видео') || action.includes('Видео')) return 'video';
  if (action.includes('файл') || action.includes('Загружен') || action.includes('документ')) return 'file';
  return 'task';
}


function formatTimestamp(ts: string): string {
  const d = new Date(ts);
  const day = d.getDate().toString().padStart(2, '0');
  const month = (d.getMonth() + 1).toString().padStart(2, '0');
  const year = d.getFullYear();
  const hours = d.getHours().toString().padStart(2, '0');
  const mins = d.getMinutes().toString().padStart(2, '0');
  return `${day}.${month}.${year}, ${hours}:${mins}`;
}

function EventRow({ event }: { event: HistoryEvent }) {
  const cfg = EVENT_ICONS[event.type];
  const IconComp = cfg.icon;

  return (
    <div className="flex gap-3 group">
      <div className="flex flex-col items-center">
        <div className={cn('w-8 h-8 rounded-full flex items-center justify-center shrink-0', cfg.color)}>
          <IconComp size={14} />
        </div>
        <div className="w-px flex-1 bg-border group-last:hidden" />
      </div>

      <div className="pb-5 flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground leading-tight">{event.title}</p>

        {event.type === 'stage_move' && event.fromStage && event.toStage && (
          <div className="flex items-center gap-1.5 mt-1">
            <Badge variant="outline" className="text-xs">{event.fromStage}</Badge>
            <ArrowRight size={12} className="text-muted-foreground" />
            <Badge variant="secondary" className="text-xs">{event.toStage}</Badge>
          </div>
        )}

        {event.outcome && (
          <div className="mt-1">
            <Badge variant="outline" className={cn('text-xs', OUTCOME_STYLE[event.outcome])}>
              {CP_OUTCOME_LABELS[event.outcome]}
            </Badge>
          </div>
        )}


        {event.detail && (
          <p className="text-xs text-muted-foreground mt-0.5">{event.detail}</p>
        )}

        {event.url && (
          <a href={event.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-0.5">
            <Link2 size={12} /> Открыть
          </a>
        )}

        <div className="flex items-center gap-3 mt-1.5">
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <User size={11} /> {event.user}
          </span>
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Clock size={11} /> {formatTimestamp(event.timestamp)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function HistoryTab({ project }: { project: Project }) {
  const [events, setEvents] = useState<HistoryEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);

    const sales = project.sales;
    const cpEvents: HistoryEvent[] = [
      ...(sales?.cp_versions ?? []).map(v => ({
        id: `cpv-${v.id}`,
        type: 'cp_version' as EventType,
        title: `Сформировано КП v${v.version}${v.kind ? ` — ${CP_KIND_LABELS[v.kind]}` : ''}`,
        detail: [
          typeof v.total_one_time === 'number' ? `Разово: ${v.total_one_time.toLocaleString('ru-RU')} ₽` : null,
          typeof v.total_monthly === 'number' && v.total_monthly > 0 ? `Ежемесячно: ${v.total_monthly.toLocaleString('ru-RU')} ₽` : null,
          v.files.length > 0 ? v.files.join(', ') : null,
        ].filter(Boolean).join(' · ') || undefined,
        user: v.author_name || 'Система',
        timestamp: v.created_at,
      })),
      ...(sales?.cp_outcome_history ?? []).map(h => ({
        id: `cpo-${h.id}`,
        type: 'cp_outcome' as EventType,
        title: h.cp_version ? `Итог согласования КП v${h.cp_version}` : 'Итог согласования КП',
        detail: h.reason,
        outcome: h.outcome,
        user: h.author_name || 'Система',
        timestamp: h.created_at,
      })),
    ];

    timelineApi.getByProject(project.id).then(entries => {
      const mapped: HistoryEvent[] = entries.map(t => ({
        id: t.id,
        type: t.action === 'stage_changed' ? 'stage_move' : classifyAction(t.action),
        title: t.action === 'stage_changed' ? 'Изменён этап проекта' : t.action,
        user: t.user_name || 'Система',
        timestamp: t.timestamp,
        fromStage: t.from_column ? COLUMN_LABELS[t.from_column as KanbanColumn] : undefined,
        toStage: t.to_column ? COLUMN_LABELS[t.to_column as KanbanColumn] : undefined,
      }));
      const all = [...mapped, ...cpEvents].sort(
        (a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)
      );
      setEvents(all);
    }).catch(() => setEvents(cpEvents.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))))
      .finally(() => setLoading(false));
  }, [project]);


  if (loading) {
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 size={20} className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
        <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-3">
          <span className="text-lg">📂</span>
        </div>
        <p className="typo-text">Пока нет записей</p>
        <p className="typo-descriptor mt-1">История операций появится по мере работы с проектом</p>
      </div>
    );
  }

  return (
    <div className="space-y-0">
      {events.map(ev => (
        <EventRow key={ev.id} event={ev} />
      ))}
    </div>
  );
}
