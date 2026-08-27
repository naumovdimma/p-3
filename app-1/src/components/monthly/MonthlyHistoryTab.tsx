import { useEffect, useState } from 'react';
import { Clock, Loader2, User } from 'lucide-react';
import { getMonthlyEvents, type MonthlyEvent } from '@/services/monthly-projects';

interface Props {
  projectId: string;
  /** Меняется при действиях в карточке — перечитать журнал */
  refreshKey?: number;
}

function formatTs(ts: string): string {
  const d = new Date(ts.includes('T') ? ts : ts.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return ts;
  const p = (n: number) => n.toString().padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** История событий договора ТО (аудит действий). */
export function MonthlyHistoryTab({ projectId, refreshKey = 0 }: Props) {
  const [events, setEvents] = useState<MonthlyEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    getMonthlyEvents(projectId)
      .then((list) => { if (alive) setEvents(list); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [projectId, refreshKey]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-10 text-muted-foreground">
        <Loader2 size={18} className="animate-spin" />
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="text-sm text-muted-foreground text-center py-10">
        Событий пока нет
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {events.map((e) => (
        <div key={e.id} className="flex gap-3 rounded-lg border border-border bg-card p-3">
          <div className="mt-0.5 h-7 w-7 shrink-0 rounded-md bg-primary/10 text-primary flex items-center justify-center">
            <Clock size={14} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="typo-text break-words">{e.action}</p>
            <p className="typo-descriptor mt-0.5 flex items-center gap-2 text-muted-foreground">
              <span className="inline-flex items-center gap-1"><User size={11} /> {e.user_name || 'Система'}</span>
              <span>{formatTs(e.timestamp)}</span>
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
