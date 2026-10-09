import { useState } from 'react';
import { Archive, CheckCircle2, MoreHorizontal, XCircle } from 'lucide-react';
import type { Project, ProjectClosure, ProjectClosureDisposition, ProjectFutureCooperation } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';

interface ProjectClosureActionProps {
  project: Project;
  userName?: string;
  onClose: (projectId: string, closure: ProjectClosure) => Promise<void>;
}

function localDateValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function ProjectClosureAction({ project, userName, onClose }: ProjectClosureActionProps) {
  const [open, setOpen] = useState(false);
  const [disposition, setDisposition] = useState<ProjectClosureDisposition | ''>('');
  const [futureCooperation, setFutureCooperation] = useState<ProjectFutureCooperation | ''>('');
  const [reason, setReason] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setDisposition('');
    setFutureCooperation('');
    setReason('');
    setFollowUpDate('');
  };

  const submit = async () => {
    if (!disposition || !futureCooperation || !reason.trim()) return;
    const closure: ProjectClosure = {
      disposition,
      future_cooperation: futureCooperation,
      reason: reason.trim(),
      follow_up_date: futureCooperation === 'possible' && followUpDate ? followUpDate : undefined,
      closed_at: new Date().toISOString(),
      closed_by: userName || undefined,
    };

    setSaving(true);
    try {
      await onClose(project.id, closure);
      toast.success(futureCooperation === 'no' ? 'Проект перенесён в архив' : 'Проект завершён; он отмечен для возможного повторного контакта');
    } catch {
      toast.error('Не удалось сохранить закрытие проекта. Данные не потеряны — попробуйте ещё раз.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label="Действия проекта" title="Действия проекта">
            <MoreHorizontal size={17} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onSelect={() => {
              reset();
              setOpen(true);
            }}
          >
            <XCircle size={15} className="mr-2" /> Завершить проект…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={open} onOpenChange={(next) => { if (!saving) setOpen(next); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Завершить проект</DialogTitle>
            <DialogDescription>
              Укажите, чем закончилась работа и стоит ли вернуться к заказчику позже. Проект не удаляется.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5">
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Результат проекта</legend>
              <RadioGroup value={disposition} onValueChange={(value) => setDisposition(value as ProjectClosureDisposition)} className="gap-2">
                <label htmlFor="closure-completed" className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 hover:bg-muted/40">
                  <RadioGroupItem id="closure-completed" value="work_completed" className="mt-0.5" />
                  <span><span className="block text-sm font-medium">Работы или договор завершены</span><span className="block text-xs text-muted-foreground">Проект попадёт в «Завершённые»</span></span>
                </label>
                <label htmlFor="closure-not-concluded" className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 hover:bg-muted/40">
                  <RadioGroupItem id="closure-not-concluded" value="deal_not_concluded" className="mt-0.5" />
                  <span><span className="block text-sm font-medium">Сделка или договор не состоялись</span><span className="block text-xs text-muted-foreground">Проект попадёт в «Отменённые»</span></span>
                </label>
              </RadioGroup>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Дальнейшее сотрудничество</legend>
              <RadioGroup value={futureCooperation} onValueChange={(value) => setFutureCooperation(value as ProjectFutureCooperation)} className="gap-2">
                <label htmlFor="closure-follow-up" className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 hover:bg-muted/40">
                  <RadioGroupItem id="closure-follow-up" value="possible" className="mt-0.5" />
                  <span><span className="block text-sm font-medium">Возможно — связаться позже</span><span className="block text-xs text-muted-foreground">Проект будет отмечен в списке повторного контакта</span></span>
                </label>
                <label htmlFor="closure-no-contact" className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 hover:bg-muted/40">
                  <RadioGroupItem id="closure-no-contact" value="no" className="mt-0.5" />
                  <span><span className="block text-sm font-medium">Нет — больше не связываться</span><span className="block text-xs text-muted-foreground">Проект будет перенесён в архив</span></span>
                </label>
              </RadioGroup>
            </fieldset>

            {futureCooperation === 'possible' && (
              <div className="space-y-2">
                <Label htmlFor="closure-follow-up-date">Когда связаться (необязательно)</Label>
                <Input
                  id="closure-follow-up-date"
                  type="date"
                  min={localDateValue(new Date())}
                  value={followUpDate}
                  onChange={(event) => setFollowUpDate(event.target.value)}
                />
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="closure-reason">Причина и комментарий</Label>
              <Textarea
                id="closure-reason"
                placeholder="Например: не устроила цена; вернуться к заказчику в следующем квартале"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                className="min-h-24 resize-y"
                maxLength={2000}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>Отмена</Button>
            <Button
              variant="destructive"
              onClick={submit}
              disabled={saving || !disposition || !futureCooperation || !reason.trim()}
            >
              {saving ? 'Сохраняем…' : futureCooperation === 'no' ? <><Archive size={15} className="mr-2" /> Архивировать</> : <><CheckCircle2 size={15} className="mr-2" /> Завершить проект</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
