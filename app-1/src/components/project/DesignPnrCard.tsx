import { Project, PnrChecklistItem, PNR_CHECKLIST_DEFAULT, Employee } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Ruler, ClipboardCheck, CheckCircle2, Circle, UserPlus, FileText, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useRole } from '@/contexts/RoleContext';
import { employeesApi, filesApi } from '@/services/api';
import { designerAssignmentApi } from '@/services/designer-assignment-api';
import { resolveBackendAssetUrl } from '@/services/asset-url';

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

interface PnrFile {
  id: number | string;
  original_name: string;
  path?: string;
}

export function DesignPnrCard({ project, onProjectUpdate }: Props) {
  const prod = project.production;
  const designerRequested = (prod as typeof prod & { designer_requested?: boolean }).designer_requested;
  const { role } = useRole();
  const canRequest = role === 'head_manager' || role === 'object_manager';
  const canAssign = role === 'tech_director' || role === 'director' || role === 'deputy_director';
  const [designers, setDesigners] = useState<Employee[]>([]);
  const [pnrFiles, setPnrFiles] = useState<PnrFile[]>([]);
  const [selectedDesigner, setSelectedDesigner] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (canAssign && !prod.designer_assignee_id) void employeesApi.getByRole('designer').then(setDesigners);
  }, [canAssign, prod.designer_assignee_id]);
  useEffect(() => {
    if (!prod.designer_assignee_id) { setPnrFiles([]); return; }
    void designerAssignmentApi.getFiles(project.id, prod.designer_assignee_id).then((files) => setPnrFiles(files as PnrFile[])).catch(() => setPnrFiles([]));
  }, [project.id, prod.designer_assignee_id]);

  const patchProd = (patch: Partial<typeof prod>) => {
    onProjectUpdate?.({ production: { ...prod, ...patch } });
  };

  const checklist: PnrChecklistItem[] =
    prod.pnr_checklist && prod.pnr_checklist.length > 0
      ? prod.pnr_checklist
      : PNR_CHECKLIST_DEFAULT;

  const doneCount = checklist.filter(i => i.done).length;
  const pnrComplete = doneCount === checklist.length;

  const assignDesigner = async (id: string) => {
    const designer = designers.find(d => d.id === id);
    if (!designer) return;
    try {
      await designerAssignmentApi.assign(project.id, id);
      patchProd({ designer_assignee_id: id, designer_assignee_name: designer.name, design_task_created: true });
      onProjectUpdate?.({ assignees: { ...project.assignees, designer: { ...designer, role: 'designer' } } });
      toast.success(`Проектировщик ${designer.name} назначен`);
    } catch { toast.error('Не удалось назначить проектировщика'); }
  };

  const confirmDesigner = async () => {
    if (!selectedDesigner) return;
    setSaving(true);
    await assignDesigner(selectedDesigner);
    setSaving(false);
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
          {designerRequested && (
            <Badge variant="outline" className={cn(
              'ml-auto',
              prod.designer_assignee_id
                ? 'border-status-success/30 text-status-success bg-status-success/10'
                : 'border-status-warning/30 text-status-warning bg-status-warning/10',
            )}>
              {prod.designer_assignee_id ? 'Назначен' : 'Ожидает назначения'}
            </Badge>
          )}
        </div>

        <div className="space-y-3">
          {!designerRequested ? canRequest ? (
            <Button variant="outline" size="sm" className="gap-1.5 w-full" onClick={async () => {
              try { await designerAssignmentApi.request(project.id); patchProd({ designer_requested: true } as Partial<typeof prod>); toast.success('Запрос на проектировщика отправлен техническому директору'); }
              catch { toast.error('Не удалось отправить запрос'); }
            }}>
              <UserPlus size={14} /> Запросить проектировщика
            </Button>
          ) : <p className="typo-descriptor text-muted-foreground">Запрос ещё не отправлен. Его отправляет менеджер проекта.</p> : !prod.designer_assignee_id ? canAssign ? <div className="p-3 rounded-lg border border-primary/30 bg-primary/5 space-y-2"><p className="typo-descriptor font-medium">Подтвердить назначение</p><p className="typo-descriptor text-muted-foreground">Выберите сотрудника проектной группы.</p><Select value={selectedDesigner} onValueChange={setSelectedDesigner} disabled={saving}><SelectTrigger aria-label="Выберите проектировщика"><SelectValue placeholder="Выберите проектировщика" /></SelectTrigger><SelectContent>{designers.map(d => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent></Select><Button size="sm" className="gap-1.5" disabled={!selectedDesigner || saving} onClick={confirmDesigner}><UserPlus size={14} /> {saving ? 'Сохранение...' : 'Подтвердить назначение'}</Button></div> : <p className="typo-descriptor text-muted-foreground">Ожидание назначения от технического директора.</p> : <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-background"><div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center"><Ruler size={16} className="text-primary" /></div><div className="flex-1"><p className="typo-text font-medium">{prod.designer_assignee_name}</p><p className="typo-descriptor">Проектировщик</p></div><Badge variant="default">Назначен</Badge><Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={async () => { if (!window.confirm('Снять назначение проектировщика?')) return; await designerAssignmentApi.unassign(project.id); patchProd({ designer_assignee_id: '', designer_assignee_name: '' }); toast.success('Назначение снято'); }}><X size={14} /></Button></div>}
          {prod.designer_assignee_id && <div className="space-y-2 pt-2 border-t border-border"><span className="typo-descriptor">Файлы из задач ПНР проектировщика</span>{pnrFiles.length ? pnrFiles.map(file => <a key={file.id} href={resolveBackendAssetUrl(file.path)} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg border border-border p-2 text-sm hover:bg-accent/50"><FileText size={15} className="text-muted-foreground" /><span className="truncate">{file.original_name}</span></a>) : <p className="typo-descriptor text-muted-foreground">Проектировщик ещё не загрузил файлы в задачи ПНР.</p>}</div>}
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
