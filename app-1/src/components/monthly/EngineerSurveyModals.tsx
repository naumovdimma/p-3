import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Camera, CheckCircle2, FileImage } from 'lucide-react';
import { monthlyApi } from '@/services/monthly-projects';
import type { MonthlyProject, MonthlyServiceCycle } from '@/types/monthly-project';
import { toast } from 'sonner';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  project: MonthlyProject;
  cycle: MonthlyServiceCycle;
}

/** Compact survey shown from cycle #2 onwards. Data from primary survey is read-only. */
export function EngineerShortSurveyModal({ open, onOpenChange, project, cycle }: Props) {
  const [investigation, setInvestigation] = useState(cycle.survey?.investigation_done ?? false);
  const [journal, setJournal] = useState(cycle.survey?.journal_photographed ?? false);
  const [photos, setPhotos] = useState<string[]>(cycle.survey?.photos ?? []);
  const [journalPhotos, setJournalPhotos] = useState<string[]>(cycle.survey?.journal_photos ?? []);
  const [comment, setComment] = useState(cycle.survey?.comment ?? '');

  const primary = project.primary_survey;

  const addPhoto = (target: 'photos' | 'journal') => {
    const url = `photo_${Date.now()}`;
    if (target === 'photos') setPhotos((p) => [...p, url]);
    else setJournalPhotos((p) => [...p, url]);
  };

  const submit = () => {
    monthlyApi.saveCycleSurvey(project.id, cycle.id, {
      investigation_done: investigation,
      journal_photographed: journal,
      photos,
      journal_photos: journalPhotos,
      comment: comment || undefined,
    });
    toast.success('Отчёт по циклу сохранён');
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle>
            ТО — {project.title} · {String(cycle.period_month).padStart(2, '0')}.{cycle.period_year}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 text-[14px]">
          <div className="rounded-lg bg-muted/40 p-3 space-y-1.5">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Данные объекта</div>
            <div>Заказчик: <span className="font-medium">{project.client_name}</span></div>
            <div>Адреса: <span className="font-medium">{project.addresses.map((a) => a.address).join('; ') || '—'}</span></div>
            {primary?.equipment_checked?.length ? (
              <div>Оборудование: <span className="font-medium">{primary.equipment_checked.join(', ')}</span></div>
            ) : null}
            {primary?.notes ? <div className="text-muted-foreground">{primary.notes}</div> : null}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1.5"><Camera className="h-4 w-4" /> Фото работ</Label>
              <Button variant="outline" size="sm" onClick={() => addPhoto('photos')}>Добавить</Button>
            </div>
            <div className="text-xs text-muted-foreground">Загружено: {photos.length}</div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1.5"><FileImage className="h-4 w-4" /> Журнал</Label>
              <Button variant="outline" size="sm" onClick={() => addPhoto('journal')}>Добавить</Button>
            </div>
            <div className="text-xs text-muted-foreground">Загружено: {journalPhotos.length}</div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              variant={investigation ? 'default' : 'outline'}
              onClick={() => setInvestigation((v) => !v)}
              className="justify-start"
            >
              <CheckCircle2 className="h-4 w-4 mr-2" /> Исследование провёл
            </Button>
            <Button
              variant={journal ? 'default' : 'outline'}
              onClick={() => setJournal((v) => !v)}
              className="justify-start"
            >
              <Camera className="h-4 w-4 mr-2" /> Журнал сфоткал
            </Button>
          </div>

          <div>
            <Label>Комментарий</Label>
            <Textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Закрыть</Button>
          <Button onClick={submit} disabled={!investigation && !journal && photos.length === 0}>Отправить</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Full primary survey — cycle #1 only. Simplified inline version. */
export function EngineerFullSurveyModal({ open, onOpenChange, project }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  project: MonthlyProject;
}) {
  const [equipment, setEquipment] = useState<string>((project.primary_survey?.equipment_checked ?? []).join(', '));
  const [notes, setNotes] = useState(project.primary_survey?.notes ?? '');
  const [representative, setRepresentative] = useState(project.primary_survey?.representative ?? '');
  const [photos, setPhotos] = useState<string[]>(project.primary_survey?.photos ?? []);
  const [journalPhotos, setJournalPhotos] = useState<string[]>(project.primary_survey?.journal_photos ?? []);

  const submit = () => {
    monthlyApi.savePrimarySurvey(project.id, {
      equipment_checked: equipment
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
      notes: notes || undefined,
      representative: representative || undefined,
      photos,
      journal_photos: journalPhotos,
    });
    toast.success('Первичная анкета сохранена');
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle>Первичная анкета — {project.title}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 text-[14px]">
          <div className="rounded-lg bg-muted/40 p-3 space-y-1.5">
            <div>Заказчик: <span className="font-medium">{project.client_name}</span></div>
            <div>Адреса: <span className="font-medium">{project.addresses.map((a) => a.address).join('; ')}</span></div>
          </div>

          <div>
            <Label>Проверенное оборудование (через запятую)</Label>
            <Input value={equipment} onChange={(e) => setEquipment(e.target.value)} placeholder="АПУ-01, РСПИ-А, ..." />
          </div>

          <div>
            <Label>Представитель заказчика</Label>
            <Input value={representative} onChange={(e) => setRepresentative(e.target.value)} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <Label>Фото работ</Label>
                <Button variant="outline" size="sm" onClick={() => setPhotos((p) => [...p, `photo_${Date.now()}`])}>+</Button>
              </div>
              <div className="text-xs text-muted-foreground">Загружено: {photos.length}</div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <Label>Журнал</Label>
                <Button variant="outline" size="sm" onClick={() => setJournalPhotos((p) => [...p, `photo_${Date.now()}`])}>+</Button>
              </div>
              <div className="text-xs text-muted-foreground">Загружено: {journalPhotos.length}</div>
            </div>
          </div>

          <div>
            <Label>Заметки</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Отмена</Button>
          <Button onClick={submit}>Сохранить</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
