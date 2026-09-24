import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clock3, Loader2 } from 'lucide-react';
import { endOfMonth, endOfWeek, format, isSameDay, startOfMonth, startOfWeek } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { getLeadActivitiesInRange } from '@/services/lead-activities';
import type { Lead } from '@/types/lead';
import type { LeadActivity } from '@/types/lead-activity';
import { LEAD_ACTIVITY_STATUS_LABELS, LEAD_ACTIVITY_TYPE_LABELS } from '@/types/lead-activity';

interface LeadCalendarViewProps {
  leads: Lead[];
  refreshKey: number;
  onOpenLead: (lead: Lead) => void;
}

export function LeadCalendarView({ leads, refreshKey, onOpenLead }: LeadCalendarViewProps) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selectedDay, setSelectedDay] = useState<Date>(() => new Date());
  const [activities, setActivities] = useState<LeadActivity[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const range = useMemo(() => ({
    from: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }).toISOString(),
    to: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }).toISOString(),
  }), [month]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getLeadActivitiesInRange(range.from, range.to)
      .then(rows => { if (!cancelled) { setActivities(rows); setLoadError(false); } })
      .catch(() => { if (!cancelled) { setActivities([]); setLoadError(true); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [range.from, range.to, refreshKey]);

  const leadById = useMemo(() => new Map(leads.map(lead => [String(lead.id), lead])), [leads]);
  const visibleActivities = useMemo(
    () => activities.filter(activity => leadById.has(String(activity.lead_id))),
    [activities, leadById],
  );
  const daysWithActivities = useMemo(() => visibleActivities.map(activity => new Date(activity.scheduled_at)), [visibleActivities]);
  const selectedActivities = useMemo(
    () => visibleActivities
      .filter(activity => isSameDay(new Date(activity.scheduled_at), selectedDay))
      .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime()),
    [selectedDay, visibleActivities],
  );

  return (
    <div className="flex-1 min-h-0 overflow-auto px-3 pb-5 sm:px-6">
      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-4 lg:grid-cols-[minmax(300px,420px)_minmax(0,1fr)]">
        <section className="rounded-xl border border-border bg-card p-2 sm:p-4" aria-label="Календарь действий по лидам">
          <div className="flex items-center justify-between gap-2 px-2 pt-2">
            <div>
              <h2 className="text-sm font-semibold">Календарь лидов</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">Выберите день, чтобы посмотреть действия</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 shrink-0"
              onClick={() => { const today = new Date(); setMonth(startOfMonth(today)); setSelectedDay(today); }}
            >
              Сегодня
            </Button>
          </div>
          <Calendar
            mode="single"
            month={month}
            selected={selectedDay}
            onMonthChange={nextMonth => { setMonth(nextMonth); setSelectedDay(startOfMonth(nextMonth)); }}
            onSelect={day => { if (day) setSelectedDay(day); }}
            modifiers={{ hasActivity: daysWithActivities }}
            modifiersClassNames={{ hasActivity: 'font-bold text-primary underline decoration-primary decoration-2 underline-offset-4' }}
            locale={ru}
            weekStartsOn={1}
            className="mx-auto w-full"
          />
          <div className="flex items-center gap-2 px-3 pb-2 text-xs text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-primary" /> Есть действие
          </div>
        </section>

        <section className="min-h-48 rounded-xl border border-border bg-card p-4" aria-live="polite">
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h2 className="text-base font-semibold">{format(selectedDay, 'd MMMM yyyy', { locale: ru })}</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {selectedActivities.length} {selectedActivities.length === 1 ? 'действие' : 'действий'}
              </p>
            </div>
            {loading && <Loader2 size={16} className="animate-spin text-muted-foreground" aria-label="Загрузка календаря" />}
          </div>
          {loadError && (
            <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              Не удалось загрузить календарь. Проверьте подключение и откройте календарь ещё раз.
            </p>
          )}
          {!loading && !loadError && selectedActivities.length === 0 && (
            <div className="flex min-h-32 flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
              <CalendarDays size={22} />
              <span>На этот день действий нет</span>
            </div>
          )}
          <div className="space-y-2">
            {selectedActivities.map(activity => {
              const lead = leadById.get(String(activity.lead_id));
              if (!lead) return null;
              const date = new Date(activity.scheduled_at);
              return (
                <button
                  key={activity.id}
                  type="button"
                  onClick={() => onOpenLead(lead)}
                  className="w-full rounded-lg border border-border p-3 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="flex items-center gap-1 text-sm font-semibold">
                      <Clock3 size={14} /> {format(date, 'HH:mm')}
                    </span>
                    <span className="text-sm">{LEAD_ACTIVITY_TYPE_LABELS[activity.activity_type]}</span>
                    <span className="text-xs text-muted-foreground">· {LEAD_ACTIVITY_STATUS_LABELS[activity.status]}</span>
                  </div>
                  <p className="mt-1 text-sm font-medium">{lead.request_number} · {lead.client_name}</p>
                  <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-xs text-muted-foreground">{activity.comment}</p>
                  {activity.result && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">Итог: {activity.result}</p>}
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
