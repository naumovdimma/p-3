import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Check, Clock3, Loader2, Plus, Save, X } from 'lucide-react';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  createLeadActivity,
  getLeadActivities,
  updateLeadActivity,
} from '@/services/lead-activities';
import type { LeadActivity, LeadActivityStatus, LeadActivityType } from '@/types/lead-activity';
import { LEAD_ACTIVITY_STATUS_LABELS, LEAD_ACTIVITY_TYPE_LABELS } from '@/types/lead-activity';

function toLocalDateTimeValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function newActivityForm() {
  const suggested = new Date();
  suggested.setHours(suggested.getHours() + 1, 0, 0, 0);
  return { activity_type: 'call' as LeadActivityType, scheduled_at: toLocalDateTimeValue(suggested), comment: '' };
}

function formatActivityDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Дата не указана' : format(date, 'd MMMM yyyy, HH:mm', { locale: ru });
}

const statusStyle: Record<LeadActivityStatus, string> = {
  planned: 'border-[hsl(var(--status-info)/.25)] bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))]',
  completed: 'border-[hsl(var(--status-success)/.25)] bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success))]',
  cancelled: 'border-border bg-muted text-muted-foreground',
};

interface LeadActivityPanelProps {
  leadId: string;
  open: boolean;
  onChanged?: () => void;
}

export function LeadActivityPanel({ leadId, open, onChanged }: LeadActivityPanelProps) {
  const [activities, setActivities] = useState<LeadActivity[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(newActivityForm);
  const [resultActivity, setResultActivity] = useState<string | null>(null);
  const [resultDraft, setResultDraft] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setActivities(await getLeadActivities(leadId));
    } catch {
      toast.error('Не удалось загрузить историю действий по лиду');
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  const handleCreate = async () => {
    if (!form.scheduled_at || !form.comment.trim()) {
      toast.error('Укажите дату, время и комментарий к действию');
      return;
    }
    const localDate = new Date(form.scheduled_at);
    if (Number.isNaN(localDate.getTime())) {
      toast.error('Проверьте дату и время действия');
      return;
    }
    setSaving(true);
    try {
      await createLeadActivity({
        lead_id: leadId,
        activity_type: form.activity_type,
        scheduled_at: localDate.toISOString(),
        comment: form.comment.trim(),
      });
      setForm(newActivityForm());
      setCreateOpen(false);
      toast.success('Действие добавлено в календарь');
      await refresh();
      onChanged?.();
    } catch {
      toast.error('Не удалось запланировать действие');
    } finally {
      setSaving(false);
    }
  };

  const saveResult = async (activity: LeadActivity) => {
    if (!resultDraft.trim()) {
      toast.error('Запишите результат созвона или встречи');
      return;
    }
    setSaving(true);
    try {
      await updateLeadActivity(activity.id, { status: 'completed', result: resultDraft.trim() });
      setResultActivity(null);
      setResultDraft('');
      toast.success('Результат сохранён');
      await refresh();
      onChanged?.();
    } catch {
      toast.error('Не удалось сохранить результат');
    } finally {
      setSaving(false);
    }
  };

  const cancelActivity = async (activity: LeadActivity) => {
    setSaving(true);
    try {
      await updateLeadActivity(activity.id, { status: 'cancelled' });
      toast.success('Действие отменено');
      await refresh();
      onChanged?.();
    } catch {
      toast.error('Не удалось отменить действие');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl border border-border bg-card overflow-hidden" aria-labelledby="lead-activity-heading">
      <div className="px-4 py-3 border-b border-border bg-muted/30 flex items-center justify-between gap-3">
        <div>
          <h3 id="lead-activity-heading" className="text-sm font-semibold flex items-center gap-2">
            <CalendarClock size={16} className="text-muted-foreground" />
            История и действия
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">Записи остаются в карточке лида</p>
        </div>
        <Button size="sm" variant="outline" className="h-9 shrink-0 gap-1.5" onClick={() => setCreateOpen(value => !value)}>
          {createOpen ? <X size={14} /> : <Plus size={14} />}
          {createOpen ? 'Закрыть' : 'Запланировать'}
        </Button>
      </div>

      {createOpen && (
        <div className="border-b border-border p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Действие</Label>
              <Select value={form.activity_type} onValueChange={value => setForm(current => ({ ...current, activity_type: value as LeadActivityType }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.entries(LEAD_ACTIVITY_TYPE_LABELS) as [LeadActivityType, string][]).map(([key, label]) => (
                    <SelectItem key={key} value={key}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lead-activity-date">Дата и время</Label>
              <Input
                id="lead-activity-date"
                type="datetime-local"
                value={form.scheduled_at}
                onChange={event => setForm(current => ({ ...current, scheduled_at: event.target.value }))}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lead-activity-comment">Комментарий</Label>
            <Textarea
              id="lead-activity-comment"
              value={form.comment}
              onChange={event => setForm(current => ({ ...current, comment: event.target.value }))}
              placeholder="О чём договориться, что уточнить или написать клиенту"
              rows={2}
            />
          </div>
          <div className="flex justify-end">
            <Button size="sm" className="gap-1.5" onClick={handleCreate} disabled={saving}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              Сохранить действие
            </Button>
          </div>
        </div>
      )}

      <div className="p-4 space-y-3">
        {loading && activities.length === 0 && (
          <div className="flex items-center justify-center gap-2 py-5 text-sm text-muted-foreground">
            <Loader2 size={16} className="animate-spin" /> Загружаю историю…
          </div>
        )}
        {!loading && activities.length === 0 && (
          <p className="py-3 text-center text-sm text-muted-foreground">
            Пока нет запланированных действий. Добавьте звонок, встречу, письмо или ВКС.
          </p>
        )}
        {activities.map(activity => (
          <article key={activity.id} className="rounded-lg border border-border p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-sm font-semibold">{LEAD_ACTIVITY_TYPE_LABELS[activity.activity_type]}</span>
                  <Badge variant="outline" className={`text-xs ${statusStyle[activity.status]}`}>
                    {LEAD_ACTIVITY_STATUS_LABELS[activity.status]}
                  </Badge>
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock3 size={13} /> {formatActivityDate(activity.scheduled_at)}
                </p>
              </div>
              {activity.status === 'planned' && resultActivity !== activity.id && (
                <div className="flex shrink-0 flex-wrap justify-end gap-1">
                  <Button size="sm" variant="outline" className="h-8 gap-1 px-2" onClick={() => { setResultActivity(activity.id); setResultDraft(''); }}>
                    <Check size={13} /> Итог
                  </Button>
                  <Button size="sm" variant="ghost" className="h-8 px-2 text-muted-foreground" onClick={() => void cancelActivity(activity)} disabled={saving}>
                    Отменить
                  </Button>
                </div>
              )}
            </div>
            <p className="whitespace-pre-wrap text-sm text-foreground">{activity.comment}</p>
            {activity.status === 'planned' && resultActivity === activity.id && (
              <div className="space-y-2 pt-1">
                <Label htmlFor={`lead-activity-result-${activity.id}`}>Результат разговора / встречи</Label>
                <Textarea
                  id={`lead-activity-result-${activity.id}`}
                  value={resultDraft}
                  onChange={event => setResultDraft(event.target.value)}
                  placeholder="С чем договорились, что отправили, какой следующий шаг"
                  rows={3}
                />
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setResultActivity(null)} disabled={saving}>Не сейчас</Button>
                  <Button size="sm" onClick={() => void saveResult(activity)} disabled={saving} className="gap-1.5">
                    {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    Сохранить итог
                  </Button>
                </div>
              </div>
            )}
            {activity.result && (
              <div className="rounded-md bg-muted/60 p-2.5">
                <p className="mb-1 text-xs font-semibold text-muted-foreground">Результат</p>
                <p className="whitespace-pre-wrap text-sm">{activity.result}</p>
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
