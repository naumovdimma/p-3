import { Project, PnrChecklistItem, PNR_CHECKLIST_DEFAULT } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { FileAttachmentRow } from './FileAttachmentRow';
import { Ruler, ClipboardCheck, CheckCircle2, Circle, UserPlus } from 'lucide-react';

const DESIGNERS = [
  { id: 'd1', name: 'Игорь Соколов' },
  { id: 'd2', name: 'Марина Зайцева' },
  { id: 'd3', name: 'Павел Орлов' },
];

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

export function DesignPnrCard({ project, onProjectUpdate }: Props) {
  const prod = project.production;

  const patchProd = (patch: Partial<typeof prod>) => {
    onProjectUpdate?.({ production: { ...prod, ...patch } });
  };

  const checklist: PnrChecklistItem[] =
    prod.pnr_checklist && prod.pnr_checklist.length > 0
      ? prod.pnr_checklist
      : PNR_CHECKLIST_DEFAULT;

  const doneCount = checklist.filter(i => i.done).length;
  const pnrComplete = doneCount === checklist.length;

  const assignDesigner = (id: string) => {
    const designer = DESIGNERS.find(d => d.id === id);
    patchProd({
      designer_assignee_id: id,
      designer_assignee_name: designer?.name || '',
      design_task_created: true,
    });
    toast.success(`Задача проектировщику создана: ${designer?.name}`, {
      description: 'Кабельный журнал и исполнительная схема ожидается',
    });
  };

  const togglePnr = (id: string) => {
    const next = checklist.map(i => (i.id === id ? { ...i, done: !i.done } : i));
    const complete = next.every(i => i.done);
    patchProd({ pnr_checklist: next, pnr_completed: complete });
    if (complete) toast.success('Пусконаладка завершена');
  };

  return (
    <div className="space-y-4">
      {/* Проектирование */}
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <Ruler size={14} className="text-muted-foreground" />
          <h4 className="typo-section-label">Проектирование</h4>
          {prod.design_task_created && (
            <Badge variant="outline" className="ml-auto border-status-success/30 text-status-success bg-status-success/10">
              Задача выдана
            </Badge>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="typo-descriptor">Проектировщик</span>
            <Select
              value={prod.designer_assignee_id || undefined}
              onValueChange={assignDesigner}
            >
              <SelectTrigger className="w-[180px] h-8 text-sm">
                <SelectValue placeholder="Назначить" />
              </SelectTrigger>
              <SelectContent>
                {DESIGNERS.map(d => (
                  <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {!prod.design_task_created && (
            <Button variant="outline" size="sm" className="gap-1.5 w-full" onClick={() => assignDesigner(DESIGNERS[0].id)}>
              <UserPlus size={14} /> Создать задачу проектировщику
            </Button>
          )}

          <FileAttachmentRow
            name="Кабельный журнал"
            uploaded={!!prod.cable_journal_uploaded}
            onUpload={() => { patchProd({ cable_journal_uploaded: true }); toast.success('Кабельный журнал загружен'); }}
            onDelete={() => patchProd({ cable_journal_uploaded: false })}
            projectId={project.id}
            category="cable_journal"
            ext="pdf"
          />
          <FileAttachmentRow
            name="Исполнительная схема"
            uploaded={!!prod.executive_scheme_uploaded}
            onUpload={() => { patchProd({ executive_scheme_uploaded: true }); toast.success('Исполнительная схема загружена'); }}
            onDelete={() => patchProd({ executive_scheme_uploaded: false })}
            projectId={project.id}
            category="executive_scheme"
            ext="pdf"
          />

          {prod.executive_scheme_uploaded && (
            <div className="flex items-center justify-between pt-2 border-t border-border">
              <span className="typo-descriptor">Корректировка схемы после монтажа</span>
              <Switch
                checked={!!prod.executive_scheme_corrected}
                onCheckedChange={(v) => {
                  patchProd({ executive_scheme_corrected: v });
                  if (v) toast.success('Схема скорректирована после монтажа');
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* ПНР */}
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <ClipboardCheck size={14} className="text-muted-foreground" />
          <h4 className="typo-section-label">Пусконаладка (ПНР)</h4>
          <Badge variant="outline" className="ml-auto">{doneCount} из {checklist.length}</Badge>
        </div>

        <p className="typo-descriptor mb-2">Каждый пункт — задача инженеру ПНР в разделе «Задачи»</p>


        <div className="space-y-1.5">
          {checklist.map(item => (
            <button
              key={item.id}
              onClick={() => togglePnr(item.id)}
              className={cn(
                'flex items-center gap-2.5 w-full p-2.5 rounded-lg border transition-colors text-left',
                item.done
                  ? 'border-status-success/30 bg-status-success-bg'
                  : 'border-border bg-card hover:bg-accent/50',
              )}
            >
              {item.done
                ? <CheckCircle2 size={16} className="text-status-success shrink-0" />
                : <Circle size={16} className="text-muted-foreground shrink-0" />}
              <span className={cn('typo-text', item.done && 'text-muted-foreground line-through')}>{item.label}</span>
            </button>
          ))}
        </div>

        {pnrComplete && (
          <div className="flex items-center gap-1.5 mt-3 text-status-success" style={{ fontSize: '13px' }}>
            <CheckCircle2 size={13} /><span>Пусконаладка завершена — можно переходить к подаче заявок</span>
          </div>
        )}
      </div>
    </div>
  );
}
