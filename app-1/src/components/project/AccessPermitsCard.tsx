import { useMemo, useState } from 'react';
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
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

export function AccessPermitsCard({ project, onProjectUpdate }: Props) {
  const prod = project.production;
  const docs = useMemo(() => ACCESS_DOC_KEYS.reduce<Record<string, boolean>>((result, key) => {
    // Read legacy Russian label keys once, while all new writes use stable keys.
    const rawDocs = prod.access_docs ?? {};
    result[key] = Boolean(rawDocs[key] || rawDocs[ACCESS_DOC_LABELS[key]]);
    return result;
  }, {}), [prod.access_docs]);
  const readyCount = ACCESS_DOC_KEYS.filter((key) => docs[key]).length;
  const [busyKind, setBusyKind] = useState<AccessDocKind | null>(null);

  const patchProd = (patch: Partial<typeof prod>) => {
    // Send only the changed keys. The stage endpoint merges this patch under
    // a row lock, so a stale render can never carry other fields backwards.
    onProjectUpdate?.({ production: patch });
  };

  const toggleDoc = (doc: AccessDocKind) => {
    patchProd({ access_docs: { ...docs, [doc]: !docs[doc] } });
  };

  const generate = async (kind: AccessDocKind) => {
    setBusyKind(kind);
    try {
      const { blob, fileName } = generateAccessPermitPdf(kind, {
        requestNumber: project.request_number,
        clientName: project.client_name,
        clientInn: project.client_inn,
        address: project.address,
        objectTitle: project.title,
        worksResponsible: prod.works_responsible,
        employees: prod.access_employees,
        vehicles: prod.access_vehicles,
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
          value={prod.works_responsible ?? ''}
          onChange={(e) => patchProd({ works_responsible: e.target.value })}
          placeholder="ФИО, должность"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label className="typo-descriptor">Сотрудники на допуск</Label>
          <Textarea
            className="min-h-[64px] resize-none text-sm"
            value={prod.access_employees ?? ''}
            onChange={(e) => patchProd({ access_employees: e.target.value })}
            placeholder="По одному ФИО в строке"
          />
        </div>
        <div>
          <Label className="typo-descriptor">Автомобили на пропуск</Label>
          <Textarea
            className="min-h-[64px] resize-none text-sm"
            value={prod.access_vehicles ?? ''}
            onChange={(e) => patchProd({ access_vehicles: e.target.value })}
            placeholder="Марка, госномер, водитель — по одной строке"
          />
        </div>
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
