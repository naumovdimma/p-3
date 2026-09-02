import { useEffect, useMemo, useState } from 'react';
import { Project } from '@/types/project';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Hammer, FileDown, Loader2, CheckCircle2, Boxes } from 'lucide-react';
import { toast } from 'sonner';
import { filesApi } from '@/services/api';
import { objectsApi, subscribeObjects } from '@/services/object-passports';
import type { ObjectPassport } from '@/types/object-passport';
import {
  generateMountingPdf,
  MOUNTING_DOC_LABELS,
  type MountingDocKind,
} from '@/services/mounting-pdf-generator';

const MOUNTING_DOC_KINDS: MountingDocKind[] = [
  'work_order',
  'mounting_act',
  'equipment_statement',
  'hidden_works_act',
];

interface Props {
  project: Project;
  /** Состояние единственной задачи этапа «Провести монтаж». */
  mountingTaskDone?: boolean;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

export function MountingWorksCard({ project, mountingTaskDone = false, onProjectUpdate }: Props) {
  const impl = project.implementation;
  const serials = impl.mounting_serials ?? {};
  const generated = impl.mounting_docs ?? {};
  const [busyKind, setBusyKind] = useState<MountingDocKind | null>(null);
  const [objectsTick, setObjectsTick] = useState(0);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => subscribeObjects(() => setObjectsTick(t => t + 1)), []);
  const passport: ObjectPassport | undefined = useMemo(() => {
    void objectsTick;
    const list = objectsApi.list();
    const byId = project.object_id ? list.find(o => o.id === project.object_id) : undefined;
    if (byId) return byId;
    const addr = (project.address || '').trim().toLowerCase();
    return addr ? list.find(o => (o.address || '').trim().toLowerCase() === addr) : undefined;
  }, [project.object_id, project.address, objectsTick]);

  const patchImpl = (patch: Partial<typeof impl>) => {
    onProjectUpdate?.({ implementation: { ...impl, ...patch } });
  };

  const readyDocs = MOUNTING_DOC_KINDS.filter(k => generated[MOUNTING_DOC_LABELS[k]]).length;
  const equipment = project.supply.equipment_list ?? [];

  /** Перенос смонтированного оборудования в паспорт объекта (реестр установленного) */
  const syncEquipmentToPassport = async (silent = false) => {
    if (!equipment.length) {
      if (!silent) toast.error('Спецификация проекта пуста');
      return;
    }
    setSyncing(true);
    try {
      const res = await objectsApi.syncProjectEquipment({
        objectId: passport?.id ?? project.object_id,
        address: project.address,
        projectId: project.id,
        projectNumber: project.request_number,
        installDate: impl.installation_date || undefined,
        items: equipment.map(e => ({
          itemId: e.id,
          name: e.name,
          quantity: e.quantity,
          serial: serials[e.id],
        })),
      });
      if (!res) {
        if (!silent) toast.error('Паспорт объекта не найден — укажите адрес объекта');
        return;
      }
      if (!silent) toast.success(`Оборудование перенесено в паспорт объекта (${equipment.length} поз.)`);
    } catch (e) {
      console.error('[MountingWorksCard] equipment sync failed', e);
      if (!silent) toast.error('Не удалось перенести оборудование в паспорт');
    } finally {
      setSyncing(false);
    }
  };


  const generate = async (kind: MountingDocKind) => {
    setBusyKind(kind);
    try {
      const { blob, fileName } = generateMountingPdf(kind, {
        requestNumber: project.request_number,
        clientName: project.client_name,
        clientInn: project.client_inn,
        address: project.address,
        objectTitle: project.title,
        engineerName: project.assignees?.engineer?.name,
        mountingDate: impl.installation_date || undefined,
        works: [{ title: 'Провести монтаж', done: mountingTaskDone }],
        equipment: equipment.map(e => ({
          name: e.name,
          quantity: e.quantity,
          serial: serials[e.id],
        })),
        note: impl.mounting_note,
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);

      const label = MOUNTING_DOC_LABELS[kind];
      try {
        await filesApi.upload(
          project.id,
          new File([blob], fileName, { type: 'application/pdf' }),
          `mounting_doc_${label}`,
        );
      } catch {
        // документ всё равно сформирован и скачан
      }

      const patch: Partial<typeof impl> = { mounting_docs: { ...generated, [label]: true } };
      if (kind === 'mounting_act') {
        patch.installation_act_uploaded = true;
        void syncEquipmentToPassport(true);
      }
      patchImpl(patch);
      toast.success(`${label} сформирован`);
    } catch (e) {
      console.error('[MountingWorksCard] generate failed', e);
      toast.error('Не удалось сформировать документ');
    } finally {
      setBusyKind(null);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-4">
      <div className="flex items-center gap-2">
        <Hammer size={14} className="text-muted-foreground" />
        <h4 className="typo-section-label">Монтажные работы и документы</h4>
        <Badge variant="outline" className="ml-auto">Задача: {mountingTaskDone ? 'выполнена' : 'в работе'}</Badge>
      </div>

      {/* Серийные номера по спецификации */}
      {equipment.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Label className="typo-descriptor">Серийные номера смонтированного оборудования</Label>
            <Button
              size="sm"
              variant="outline"
              className="ml-auto h-7 gap-1"
              disabled={syncing}
              onClick={() => syncEquipmentToPassport()}
            >
              {syncing ? <Loader2 size={12} className="animate-spin" /> : <Boxes size={12} />}
              В паспорт объекта
            </Button>
          </div>
          <p className="typo-descriptor text-muted-foreground">
            Позиции с серийниками попадают в реестр установленного оборудования паспорта объекта
            (автоматически при формировании акта монтажа).
          </p>
          {equipment.map(item => (
            <div key={item.id} className="flex items-center gap-2">
              <span className="typo-descriptor flex-1 truncate">{item.name} × {item.quantity}</span>
              <Input
                className="h-8 w-[180px] text-sm"
                placeholder="S/N"
                value={serials[item.id] ?? ''}
                onChange={(e) => patchImpl({ mounting_serials: { ...serials, [item.id]: e.target.value } })}
              />
            </div>
          ))}
        </div>
      )}

      <div>
        <Label className="typo-descriptor">Замечания по монтажу (попадут в акт)</Label>
        <Textarea
          className="min-h-[56px] resize-none text-sm"
          value={impl.mounting_note ?? ''}
          onChange={(e) => patchImpl({ mounting_note: e.target.value })}
          placeholder="Например: не смонтирован датчик в помещении 204 — нет доступа"
        />
      </div>

      {/* Генерация документов */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <Label className="typo-descriptor">Документы монтажа</Label>
          <Badge variant="outline" className="ml-auto">{readyDocs} из {MOUNTING_DOC_KINDS.length}</Badge>
        </div>
        {MOUNTING_DOC_KINDS.map(kind => {
          const label = MOUNTING_DOC_LABELS[kind];
          const generatedAlready = !!generated[label];
          return (
            <div key={kind} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
              <span className="typo-descriptor truncate">{label}</span>
              <div className="flex items-center gap-2">
                <Badge variant={mountingTaskDone ? 'default' : 'secondary'} className="gap-1">
                  <CheckCircle2 size={11} /> {mountingTaskDone ? 'Выполнено' : 'Не выполнено'}
                </Badge>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1"
                  disabled={busyKind !== null}
                  onClick={() => generate(kind)}
                >
                  {busyKind === kind ? <Loader2 size={12} className="animate-spin" /> : <FileDown size={12} />}
                  {generatedAlready ? 'Перегенерировать' : 'Сформировать'}
                </Button>
              </div>
            </div>
          );
        })}
        <p className="typo-descriptor text-muted-foreground">
          Документы формируются автоматически из данных проекта, спецификации и чек-листа, скачиваются и сохраняются во вкладку «Документы».
        </p>
      </div>
    </div>
  );
}
