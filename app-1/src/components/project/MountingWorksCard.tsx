import { useEffect, useMemo, useState } from 'react';
import { Project } from '@/types/project';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Hammer, FileDown, Loader2, Map, ExternalLink, CheckCircle2, Boxes } from 'lucide-react';
import { toast } from 'sonner';
import { filesApi } from '@/services/api';
import { objectsApi, subscribeObjects, resolveObjectFileUrl, openObjectPassport } from '@/services/object-passports';
import type { ObjectPassport } from '@/types/object-passport';
import {
  generateMountingPdf,
  MOUNTING_DOC_LABELS,
  type MountingDocKind,
} from '@/services/mounting-pdf-generator';
import {
  buildProjectChecklist,
  flattenChecklist,
  checklistTemplatesApi,
  subscribeChecklistTemplates,
} from '@/services/mounting-checklist-templates';

const MOUNTING_DOC_KINDS: MountingDocKind[] = [
  'work_order',
  'mounting_act',
  'equipment_statement',
  'hidden_works_act',
];

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

export function MountingWorksCard({ project, onProjectUpdate }: Props) {
  const impl = project.implementation;
  const checklist = impl.mounting_checklist ?? {};
  const serials = impl.mounting_serials ?? {};
  const generated = impl.mounting_docs ?? {};
  const [busyKind, setBusyKind] = useState<MountingDocKind | null>(null);
  const [objectsTick, setObjectsTick] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [templatesTick, setTemplatesTick] = useState(0);
  const [templatesLoading, setTemplatesLoading] = useState(true);
  const [templatesError, setTemplatesError] = useState(false);

  useEffect(() => subscribeObjects(() => setObjectsTick(t => t + 1)), []);
  useEffect(() => {
    const unsubscribe = subscribeChecklistTemplates(() => setTemplatesTick(t => t + 1));
    checklistTemplatesApi.load().catch(() => setTemplatesError(true)).finally(() => setTemplatesLoading(false));
    return unsubscribe;
  }, []);

  /** Чек-лист разворачивается из справочника шаблонов по системам объекта */
  const sections = useMemo(() => {
    void templatesTick;
    return buildProjectChecklist(project);
  }, [project, templatesTick]);
  const allWorks = useMemo(() => flattenChecklist(sections), [sections]);

  const passport: ObjectPassport | undefined = useMemo(() => {
    void objectsTick;
    const list = objectsApi.list();
    const byId = project.object_id ? list.find(o => o.id === project.object_id) : undefined;
    if (byId) return byId;
    const addr = (project.address || '').trim().toLowerCase();
    return addr ? list.find(o => (o.address || '').trim().toLowerCase() === addr) : undefined;
  }, [project.object_id, project.address, objectsTick]);

  const btiFromPassport = passport?.attachments?.filter(a => a.category === 'bti_plans') ?? [];

  const patchImpl = (patch: Partial<typeof impl>) => {
    onProjectUpdate?.({ implementation: { ...impl, ...patch } });
  };

  const doneCount = allWorks.filter(w => checklist[w.title]).length;
  const readyDocs = MOUNTING_DOC_KINDS.filter(k => generated[MOUNTING_DOC_LABELS[k]]).length;
  const equipment = project.supply.equipment_list ?? [];

  const acceptBtiFromPassport = () => {
    const first = btiFromPassport[0];
    if (!first) return;
    patchImpl({ bti_drawing_uploaded: true, bti_plan_from_passport: first.name });
    toast.success('План БТИ принят из паспорта объекта');
  };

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
        works: allWorks.map(w => ({ title: w.title, done: !!checklist[w.title] })),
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
        <Badge variant="outline" className="ml-auto">{doneCount} из {allWorks.length} работ</Badge>
      </div>

      {/* План БТИ из паспорта объекта */}
      <div className="rounded-lg border border-border p-3 space-y-2">
        <div className="flex items-center gap-2">
          <Map size={14} className="text-muted-foreground" />
          <span className="typo-descriptor font-medium text-foreground">План БТИ</span>
          {impl.bti_drawing_uploaded && (
            <Badge variant="default" className="ml-auto gap-1"><CheckCircle2 size={11} /> получен</Badge>
          )}
        </div>
        {btiFromPassport.length > 0 ? (
          <div className="space-y-1.5">
            {btiFromPassport.map(att => (
              <div key={att.id} className="flex items-center justify-between gap-2">
                <span className="typo-descriptor truncate">{att.name}</span>
                {att.url && (
                  <Button variant="ghost" size="sm" className="h-7 gap-1" asChild>
                    <a href={resolveObjectFileUrl(att.url)} target="_blank" rel="noreferrer">
                      <ExternalLink size={12} /> Открыть
                    </a>
                  </Button>
                )}
              </div>
            ))}
            {!impl.bti_drawing_uploaded && (
              <Button size="sm" variant="outline" className="h-7" onClick={acceptBtiFromPassport}>
                Принять из паспорта объекта
              </Button>
            )}
            {impl.bti_plan_from_passport && (
              <p className="typo-descriptor text-muted-foreground">
                Источник: паспорт объекта — {impl.bti_plan_from_passport}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-1.5">
            <p className="typo-descriptor text-muted-foreground">
              В паспорте объекта нет плана БТИ. Запросите его у заказчика и загрузите в паспорт — он будет доступен на всех этапах.
            </p>
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1"
              onClick={() => openObjectPassport({ id: passport?.id, address: project.address })}
            >
              <ExternalLink size={12} /> Открыть паспорт объекта
            </Button>
          </div>
        )}
      </div>

      {/* Чек-лист монтажа — из шаблонов по типам систем */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Label className="typo-descriptor">Чек-лист монтажа</Label>
          <span className="typo-descriptor text-muted-foreground ml-auto">по шаблонам систем объекта</span>
        </div>
        {templatesLoading && <p className="typo-descriptor text-muted-foreground">Загрузка опубликованного чек-листа…</p>}
        {templatesError && <p className="text-sm text-destructive">Не удалось загрузить чек-лист с сервера</p>}
        {!templatesLoading && !templatesError && sections.length === 0 && <p className="typo-descriptor text-muted-foreground">Опубликованных пунктов для систем объекта нет</p>}
        {sections.map(section => (
          <div key={section.system} className="space-y-1.5">
            <p className="typo-descriptor font-medium text-foreground">{section.label}</p>
            {section.items.map(work => (
              <label key={work.id} className="flex items-start gap-2 cursor-pointer">
                <Checkbox
                  className="mt-0.5"
                  checked={!!checklist[work.title]}
                  onCheckedChange={(v) => patchImpl({ mounting_checklist: { ...checklist, [work.title]: !!v } })}
                />
                <span className="typo-descriptor">
                  {work.title}
                  {work.hidden_works && <Badge variant="outline" className="ml-1.5 align-middle">скрытые работы</Badge>}
                  {work.requires_photo && <Badge variant="outline" className="ml-1.5 align-middle">фото</Badge>}
                  {work.requires_serial && <Badge variant="outline" className="ml-1.5 align-middle">S/N</Badge>}
                </span>
              </label>
            ))}
          </div>
        ))}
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
          const done = !!generated[label];
          return (
            <div key={kind} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
              <span className="typo-descriptor truncate">{label}</span>
              <div className="flex items-center gap-2">
                {done && <Badge variant="default" className="gap-1"><CheckCircle2 size={11} /> сформирован</Badge>}
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1"
                  disabled={busyKind !== null}
                  onClick={() => generate(kind)}
                >
                  {busyKind === kind ? <Loader2 size={12} className="animate-spin" /> : <FileDown size={12} />}
                  {done ? 'Перегенерировать' : 'Сформировать'}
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
