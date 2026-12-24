import { toast } from 'sonner';
import { FileText, Trash2, Upload, ExternalLink, Download } from 'lucide-react';
import { monthlyFilesApi } from '@/services/monthly-projects';
import type { MonthlyProject, MonthlyServiceCycle, MonthlyDocument } from '@/types/monthly-project';
import { resolveBackendAssetUrl } from '@/services/asset-url';
import type { VisitFile } from '@/services/monthly-visit-evidence';

export function resolveFileUrl(url?: string): string | undefined {
  return resolveBackendAssetUrl(url);
}

export type CycleDocType = MonthlyDocument['type'];

interface CycleAttachSlotProps {
  project: MonthlyProject;
  cycle: MonthlyServiceCycle;
  label: string;
  docType: CycleDocType;
  disabled?: boolean;
  /** Файлы приходят из внешней системы (1С) — только просмотр и скачивание. */
  downloadOnly?: boolean;
  /** Привязка слота к конкретному объекту обслуживания (адресу). */
  addressId?: string;
  visitFiles?: VisitFile[];
  visitSummary?: string;
  accept?: string;
  hint?: string;
  onAfterUpload?: () => void;
  onAfterRemove?: (remainingOfType: MonthlyProject['documents']) => void;
}

export function CycleAttachSlot({
  project,
  cycle,
  label,
  docType,
  disabled,
  downloadOnly,
  addressId,
  visitFiles = [],
  visitSummary,
  accept,
  hint,
  onAfterUpload,
  onAfterRemove,
}: CycleAttachSlotProps) {
  const inputId = `cycle-upload-${cycle.id}-${docType}-${addressId ?? 'all'}`;
  const uploadCategory = addressId ? `${docType}#${addressId}` : docType;
  const items = project.documents.filter(
    (d) =>
      d.cycle_id === cycle.id &&
      d.type === docType &&
      (addressId ? d.category === uploadCategory : true),
  );
  const readOnly = disabled || downloadOnly;

  const handleFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    let ok = 0;
    for (const file of Array.from(list)) {
      try {
        await monthlyFilesApi.upload(project.id, cycle.id, uploadCategory, file);
        ok++;
      } catch (err) {
        console.warn('upload failed', err);
        toast.error(`Не удалось загрузить «${file.name}»`);
      }
    }
    if (ok > 0) {
      toast.success(ok === 1 ? 'Файл загружен' : `Загружено файлов: ${ok}`);
      onAfterUpload?.();
    }
  };

  const removeDoc = async (id: string) => {
    try {
      await monthlyFilesApi.remove(project.id, id);
      onAfterRemove?.(items.filter((x) => x.id !== id));
    } catch {
      toast.error('Не удалось удалить файл');
    }
  };

  return (
    <div className="rounded-md border border-dashed border-border/70 p-2.5 space-y-2 bg-muted/20">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-foreground truncate">{label}</div>
          {hint && <div className="text-[12px] text-muted-foreground">{hint}</div>}
        </div>
        {!readOnly && (
          <>
            <input
              id={inputId}
              type="file"
              multiple
              className="sr-only"
              accept={accept || 'image/*,application/pdf,.doc,.docx,.xls,.xlsx'}
              onChange={(e) => {
                const list = e.target.files;
                handleFiles(list).finally(() => {
                  e.target.value = '';
                });
              }}
            />
            <label
              htmlFor={inputId}
              className="inline-flex shrink-0 items-center h-7 px-2 text-xs rounded-md border border-border bg-background hover:bg-muted cursor-pointer"
            >
              <Upload size={12} className="mr-1" /> Загрузить
            </label>
          </>
        )}
      </div>
      {visitSummary && <div className="text-xs text-primary">{visitSummary}</div>}
      {visitFiles.map(file => (
        <a key={file.id} href={file.path} target="_blank" rel="noreferrer"
          className="flex items-center gap-2 rounded border bg-background px-2 py-1.5 text-xs hover:text-primary">
          <FileText size={13} className="shrink-0 text-primary" />
          <span className="min-w-0 flex-1 truncate">{file.original_name || 'Вложение'}</span>
          <span className="shrink-0 text-muted-foreground">Анкета №{file.visitId} · {file.date.split('-').reverse().join('.')}</span>
          <ExternalLink size={12} className="shrink-0" />
        </a>
      ))}
      {items.length === 0 && !visitFiles.length && !visitSummary ? (
        <div className="text-xs text-muted-foreground">
          {downloadOnly ? 'Документы ещё не сформированы' : 'Файлов пока нет'}
        </div>
      ) : (
        <div className="space-y-1">
          {items.map((d) => {
            const url = d.data_url || resolveFileUrl(d.file_url);
            return (
              <div key={d.id} className="flex items-center gap-2 text-xs bg-background border border-border rounded px-2 py-1">
                <FileText size={12} className="text-muted-foreground shrink-0" />
                <span className="truncate flex-1" title={d.name}>{d.name}</span>
                {url && (
                  <a href={url} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-foreground" title="Открыть">
                    <ExternalLink size={12} />
                  </a>
                )}
                {url && (
                  <a href={url} download={d.name} className="text-muted-foreground hover:text-foreground" title="Скачать">
                    <Download size={12} />
                  </a>
                )}
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => removeDoc(d.id)}
                    className="text-muted-foreground hover:text-status-error"
                    title="Удалить"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
