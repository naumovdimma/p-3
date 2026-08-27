import { useState } from 'react';
import { PauseCircle, PlayCircle, Ban, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';
import { monthlyApi } from '@/services/monthly-projects';
import { MONTHLY_LIFECYCLE_LABELS, type MonthlyProject } from '@/types/monthly-project';

interface Props {
  project: MonthlyProject;
  canManage: boolean;
  userName?: string;
}

/** Управление состоянием договора ТО: приостановка / возобновление / расторжение. */
export function MonthlyLifecycleCard({ project, canManage, userName }: Props) {
  const state = project.lifecycle_state ?? 'active';
  const [mode, setMode] = useState<'suspend' | 'terminate' | null>(null);
  const [reason, setReason] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!reason.trim()) {
      toast.error('Укажите причину');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'suspend') {
        await monthlyApi.suspend(project.id, reason.trim(), userName);
        toast.success('Обслуживание приостановлено');
      } else {
        await monthlyApi.terminate(project.id, reason.trim(), date, userName);
        toast.success('Договор расторгнут');
      }
      setMode(null);
      setReason('');
    } catch {
      toast.error('Не удалось сохранить');
    } finally {
      setBusy(false);
    }
  };

  const resume = async () => {
    try {
      await monthlyApi.resume(project.id, userName);
      toast.success('Обслуживание возобновлено');
    } catch {
      toast.error('Не удалось возобновить');
    }
  };

  return (
    <>
      <section className="rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="typo-section-label">Состояние договора</h4>
          <span
            className={
              state === 'active'
                ? 'status-chip bg-status-success/10 text-status-success'
                : state === 'suspended'
                  ? 'status-chip bg-status-warning-bg text-status-warning'
                  : 'status-chip bg-status-error-bg text-status-error'
            }
          >
            {MONTHLY_LIFECYCLE_LABELS[state]}
          </span>
        </div>

        {state === 'suspended' && (
          <p className="typo-text text-muted-foreground">
            Приостановлено {project.suspended_at?.slice(0, 10)} — {project.suspend_reason}.
            Начисления новых периодов не создаются.
          </p>
        )}
        {state === 'terminated' && (
          <p className="typo-text text-muted-foreground">
            Расторгнут {project.termination_date} — {project.termination_reason}.
          </p>
        )}
        {state === 'active' && (
          <p className="typo-text text-muted-foreground">
            Обслуживание идёт по графику, биллинг активен.
          </p>
        )}

        {canManage && (
          <div className="flex flex-wrap gap-2 pt-1">
            {state === 'active' && (
              <>
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setMode('suspend')}>
                  <PauseCircle size={14} /> Приостановить
                </Button>
                <Button size="sm" variant="ghost" className="gap-1.5 text-destructive" onClick={() => setMode('terminate')}>
                  <Ban size={14} /> Расторгнуть
                </Button>
              </>
            )}
            {state === 'suspended' && (
              <>
                <Button size="sm" className="gap-1.5" onClick={resume}>
                  <PlayCircle size={14} /> Возобновить
                </Button>
                <Button size="sm" variant="ghost" className="gap-1.5 text-destructive" onClick={() => setMode('terminate')}>
                  <Ban size={14} /> Расторгнуть
                </Button>
              </>
            )}
          </div>
        )}
      </section>

      <Dialog open={mode !== null} onOpenChange={(o) => !o && setMode(null)}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>
              {mode === 'suspend' ? 'Приостановить обслуживание' : 'Расторгнуть договор'}
            </DialogTitle>
            <DialogDescription>
              {mode === 'suspend'
                ? 'Новые периоды не будут начисляться до возобновления.'
                : 'Договор будет закрыт, дальнейший биллинг прекращается.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {mode === 'terminate' && (
              <div className="space-y-1.5">
                <Label className="typo-text">Дата расторжения</Label>
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
            )}
            <div className="space-y-1.5">
              <Label className="typo-text">Причина</Label>
              <Textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={mode === 'suspend' ? 'Например: задолженность по оплате 2 периода' : 'Например: отказ заказчика от услуг'}
              />
            </div>
            <p className="typo-descriptor flex items-start gap-1.5 text-muted-foreground">
              <AlertTriangle size={13} className="mt-0.5 shrink-0" />
              Действие фиксируется в истории договора.
            </p>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setMode(null)}>Отмена</Button>
            <Button onClick={submit} disabled={busy}>
              {mode === 'suspend' ? 'Приостановить' : 'Расторгнуть'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
