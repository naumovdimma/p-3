import { useEffect, useMemo, useRef, useState } from 'react';
import { Project } from '@/types/project';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { KeyRound, FileDown, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { FileAttachmentRow } from './FileAttachmentRow';
import { filesApi } from '@/services/api';
import {
  generateAccessPermitPdf,
  ACCESS_DOC_LABELS,
  type AccessDocKind,
} from '@/services/access-permits-pdf-generator';

const ACCESS_DOC_KINDS: AccessDocKind[] = [
  'responsible_letter',
  'responsible_order',
  'employees_list',
  'vehicles_request',
];

const ACCESS_DOC_KEYS = ACCESS_DOC_KINDS;

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void | Promise<Project | void>;
}

type AccessField = 'works_responsible' | 'access_employees' | 'access_vehicles';
type AccessDraft = Pick<NonNullable<Project['production']>, AccessField>;

export function AccessPermitsCard({ project, onProjectUpdate }: Props) {
  const prod = project.production;
  const responsibleFromProject = prod.works_responsible ?? '';
  const employeesFromProject = prod.access_employees ?? '';
  const vehiclesFromProject = prod.access_vehicles ?? '';
  const docs = useMemo(() => ACCESS_DOC_KEYS.reduce<Record<string, boolean>>((result, key) => {
    // Read legacy Russian label keys once, while all new writes use stable keys.
    const rawDocs = prod.access_docs ?? {};
    result[key] = Boolean(rawDocs[key] || rawDocs[ACCESS_DOC_LABELS[key]]);
    return result;
  }, {}), [prod.access_docs]);
  const readyCount = ACCESS_DOC_KEYS.filter((key) => docs[key]).length;
  const [busyKind, setBusyKind] = useState<AccessDocKind | null>(null);
  const [dirtyCount, setDirtyCount] = useState(0);
  const [draft, setDraft] = useState<AccessDraft>(() => ({
    works_responsible: responsibleFromProject,
    access_employees: employeesFromProject,
    access_vehicles: vehiclesFromProject,
  }));
  const dirtyFields = useRef<Set<AccessField>>(new Set());
  const draftProjectId = useRef(project.id);

  // Project updates caused by another control may arrive while this card has a
  // draft. Only refresh fields that the user is not currently editing.
  useEffect(() => {
    if (draftProjectId.current !== project.id) {
      draftProjectId.current = project.id;
      dirtyFields.current.clear();
      setDirtyCount(0);
      setDraft({
        works_responsible: responsibleFromProject,
        access_employees: employeesFromProject,
        access_vehicles: vehiclesFromProject,
      });
      return;
    }
    setDraft((current) => {
      const next = { ...current };
      (Object.keys(next) as AccessField[]).forEach((field) => {
        if (dirtyFields.current.has(field)) return;
        next[field] = field === 'works_responsible'
          ? responsibleFromProject
          : field === 'access_employees' ? employeesFromProject : vehiclesFromProject;
      });
      return next;
    });
  }, [project.id, responsibleFromProject, employeesFromProject, vehiclesFromProject]);

  const patchProd = (patch: Partial<typeof prod>) => {
    // Send only the changed keys. The stage endpoint merges this patch under
    // a row lock, so a stale render can never carry other fields backwards.
    onProjectUpdate?.({ production: patch } as Partial<Project>);
  };

  const updateDraft = (field: AccessField, value: string) => {
    dirtyFields.current.add(field);
    setDirtyCount(dirtyFields.current.size);
    setDraft((current) => ({ ...current, [field]: value }));
  };

  const saveFields = async (fields: AccessField[]): Promise<AccessDraft | null> => {
    if (!onProjectUpdate) {
      toast.error('Нет прав на сохранение данных проекта');
      return null;
    }
    const updates = fields.reduce<Partial<AccessDraft>>((result, field) => {
      result[field] = draft[field];
      return result;
    }, {});
    try {
      const saved = await onProjectUpdate({ production: updates } as Partial<Project>);
      const savedProduction = saved && 'production' in saved ? saved.production : undefined;
      setDraft((current) => {
        const next = { ...current };
        fields.forEach((field) => {
          dirtyFields.current.delete(field);
          next[field] = savedProduction?.[field] ?? draft[field];
        });
        return next;
      });
      setDirtyCount(dirtyFields.current.size);
      return fields.reduce<AccessDraft>((result, field) => {
        result[field] = savedProduction?.[field] ?? draft[field];
        return result;
      }, { ...draft });
    } catch {
      toast.error('Не удалось сохранить данные. Документ не сформирован.');
      return null;
    }
  };

  const dependenciesFor = (kind: AccessDocKind): AccessField[] => {
    if (kind === 'employees_list') return ['access_employees'];
    if (kind === 'vehicles_request') return ['access_vehicles'];
    if (kind === 'responsible_letter') return ['works_responsible', 'access_employees'];
    return ['works_responsible'];
  };

  const toggleDoc = (doc: AccessDocKind) => {
    patchProd({ access_docs: { ...docs, [doc]: !docs[doc] } });
  };

  const generate = async (kind: AccessDocKind) => {
    setBusyKind(kind);
    try {
      const savedDraft = await saveFields(dependenciesFor(kind));
      if (!savedDraft) return;
      const { blob, fileName } = generateAccessPermitPdf(kind, {
        requestNumber: project.request_number,
        clientName: project.client_name,
        clientInn: project.client_inn,
        address: project.address,
        objectTitle: project.title,
        worksResponsible: savedDraft.works_responsible,
        employees: savedDraft.access_employees,
        vehicles: savedDraft.access_vehicles,
      });

      // Скачиваем локально
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);

      // И сохраняем в документы проекта
      const label = ACCESS_DOC_LABELS[kind];
      try {
        await filesApi.upload(
          project.id,
          new File([blob], fileName, { type: 'application/pdf' }),
          `access_doc_${label}`,
        );
      } catch {
        // локальная генерация всё равно состоялась
      }
      patchProd({ access_docs: { ...docs, [kind]: true } });
      toast.success(`${label} сформирован`);
    } catch (e) {
      console.error('[AccessPermitsCard] generate failed', e);
      toast.error('Не удалось сформировать документ');
    } finally {
      setBusyKind(null);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
      <div className="flex items-center gap-2">
        <KeyRound size={14} className="text-muted-foreground" />
        <h4 className="typo-section-label">Пропуска и допуски</h4>
        <Badge variant="outline" className="ml-auto">{readyCount} из {ACCESS_DOC_KEYS.length}</Badge>
      </div>

      <div>
        <Label className="typo-descriptor">Ответственный за производство работ</Label>
        <Input
          className="h-8 text-sm"
          value={draft.works_responsible}
          onChange={(e) => updateDraft('works_responsible', e.target.value)}
          placeholder="ФИО, должность"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label className="typo-descriptor">Сотрудники на допуск</Label>
          <Textarea
            className="min-h-[64px] resize-none text-sm"
            value={draft.access_employees}
            onChange={(e) => updateDraft('access_employees', e.target.value)}
            placeholder="По одному ФИО в строке"
          />
        </div>
        <div>
          <Label className="typo-descriptor">Автомобили на пропуск</Label>
          <Textarea
            className="min-h-[64px] resize-none text-sm"
            value={draft.access_vehicles}
            onChange={(e) => updateDraft('access_vehicles', e.target.value)}
            placeholder="Марка, госномер, водитель — по одной строке"
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
        <p className="text-xs text-muted-foreground">
          Данные сохраняются только вручную или перед формированием документа.
        </p>
        <Button
          variant="outline"
          size="sm"
          disabled={busyKind !== null || dirtyCount === 0}
          onClick={() => saveFields(['works_responsible', 'access_employees', 'access_vehicles'])}
        >
          Сохранить данные
        </Button>
      </div>

      <div className="space-y-1.5">
        {ACCESS_DOC_KINDS.map(kind => {
          const doc = ACCESS_DOC_LABELS[kind];
          return (
            <div key={kind} className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <FileAttachmentRow
                  name={doc}
                  uploaded={!!docs[kind]}
                  projectId={project.id}
                  category={`access_doc_${doc}`}
                  ext="pdf"
                  onUpload={() => toggleDoc(kind)}
                  onDelete={() => toggleDoc(kind)}
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                className="h-7 shrink-0 gap-1.5 text-xs"
                disabled={busyKind !== null}
                onClick={() => generate(kind)}
              >
                {busyKind === kind
                  ? <Loader2 size={12} className="animate-spin" />
                  : <FileDown size={12} />}
                Сформировать
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
