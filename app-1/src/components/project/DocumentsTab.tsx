import { useState, useEffect, useRef, useCallback } from 'react';
import { Project } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import {
  Upload, FileText, Image, Video, File as FileIcon,
  Trash2, Loader2, X,
} from 'lucide-react';
import { toast } from 'sonner';
import { filesApi } from '@/services/api';
import { cn } from '@/lib/utils';
import { resolveBackendAssetUrl } from '@/services/asset-url';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';

interface DocumentsTabProps {
  project: Project;
  readOnly?: boolean;
}

interface BackendFile {
  id: number;
  task_id?: number | string | null;
  entity_type?: string;
  original_name: string;
  path: string;
  mime_type: string;
  size: number;
  category: string | null;
  created_at: string;
}

function fileIcon(mime: string) {
  if (mime?.startsWith('image/')) return Image;
  if (mime?.startsWith('video/')) return Video;
  return FileText;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

function FileRow({ file, onDelete, readOnly }: { file: BackendFile; onDelete: (id: number) => void; readOnly?: boolean }) {
  const Icon = fileIcon(file.mime_type);
  const downloadUrl = resolveBackendAssetUrl(file.path) || '#';

  const content = (
    <>
      <Icon size={16} className="text-muted-foreground shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm text-foreground truncate">{file.original_name}</p>
        <p className="typo-descriptor text-muted-foreground">
          {formatSize(file.size)}
          {file.created_at && ` · ${format(new Date(file.created_at), 'd MMM yyyy', { locale: ru })}`}
        </p>
      </div>
      {!readOnly && (
        <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDelete(file.id); }}
          >
            <Trash2 size={14} className="text-muted-foreground hover:text-status-error" />
          </Button>
        </div>
      )}
    </>
  );

  if (readOnly) {
    return <div className="flex items-center gap-3 py-2 px-3 rounded-lg border border-border bg-background">{content}</div>;
  }

  return (
    <a
      href={downloadUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-3 py-2 px-3 rounded-lg border border-border bg-background hover:bg-accent/50 transition-colors group cursor-pointer"
    >
      {content}
    </a>
  );
}

export function DocumentsTab({ project, readOnly }: DocumentsTabProps) {
  const [files, setFiles] = useState<BackendFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadFiles = useCallback(async () => {
    try {
      const data = await filesApi.getByProject(project.id);
      setFiles(data as BackendFile[]);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [project.id]);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  // Refresh when files change anywhere in the project (e.g. uploads from stage attachments).
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { projectId?: string } | undefined;
      if (!detail?.projectId || detail.projectId === project.id) {
        loadFiles();
      }
    };
    window.addEventListener('project-files-changed', handler as EventListener);
    return () => window.removeEventListener('project-files-changed', handler as EventListener);
  }, [loadFiles, project.id]);

  const uploadFiles = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;

    setUploading(true);
    let successCount = 0;

    for (const file of arr) {
      try {
        await filesApi.upload(project.id, file, 'other');
        successCount++;
      } catch {
        toast.error(`Ошибка загрузки: ${file.name}`);
      }
    }

    if (successCount > 0) {
      toast.success(`Загружено файлов: ${successCount}`);
      await loadFiles();
    }
    setUploading(false);
  };

  const handleDelete = async (id: number) => {
    try {
      await filesApi.delete(String(id));
      setFiles(prev => prev.filter(f => f.id !== id));
      toast.success('Файл удалён');
    } catch {
      toast.error('Ошибка удаления файла');
    }
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    if (e.dataTransfer.files.length > 0) {
      uploadFiles(e.dataTransfer.files);
    }
  }, [project.id]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
  }, []);

  const taskFiles = files.filter((file) => file.task_id != null || file.entity_type === 'task');
  const projectFiles = files.filter((file) => file.task_id == null && file.entity_type !== 'task');

  const renderFileGroup = (group: BackendFile[]) => {
    const nonImages = group.filter((file) => !file.mime_type?.startsWith('image/'));
    const images = group.filter((file) => file.mime_type?.startsWith('image/'));
    return (
      <>
        {nonImages.length > 0 && (
          <div className="space-y-1">
            {nonImages.map(file => <FileRow key={file.id} file={file} onDelete={handleDelete} readOnly={readOnly} />)}
          </div>
        )}
        {images.length > 0 && (
          <div>
            <p className="typo-section-label mb-2">Изображения</p>
            <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-2">
              {images.map(img => {
                const url = resolveBackendAssetUrl(img.path) || '#';
                return (
                  <div key={img.id} className="group relative aspect-square rounded-lg overflow-hidden bg-muted border border-border hover:border-primary/50 transition-colors cursor-pointer" title={img.original_name} onClick={() => setPreviewUrl(url)}>
                    <img src={url} alt={img.original_name} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                    {!readOnly && <button type="button" onClick={(e) => { e.stopPropagation(); handleDelete(img.id); }} className="absolute top-1 right-1 p-1 rounded-md bg-background/80 text-muted-foreground hover:text-status-error opacity-0 group-hover:opacity-100 transition-opacity" title="Удалить"><Trash2 size={14} /></button>}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </>
    );
  };

  return (
    <div className="space-y-4">
      {/* Upload area with drag-and-drop */}
      {!readOnly && (
        <>
          <input
            ref={inputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) uploadFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            className={cn(
              'w-full flex flex-col items-center gap-2 p-6 rounded-xl border-2 border-dashed transition-colors cursor-pointer',
              dragOver
                ? 'border-primary bg-primary/5'
                : 'border-border bg-muted/20 hover:bg-muted/40 hover:border-primary/30',
              uploading && 'pointer-events-none opacity-60',
            )}
            onClick={() => inputRef.current?.click()}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
          >
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
              {uploading ? (
                <Loader2 size={20} className="text-primary animate-spin" />
              ) : (
                <Upload size={20} className="text-primary" />
              )}
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-foreground">
                {uploading ? 'Загрузка...' : 'Загрузить файл'}
              </p>
              <p className="typo-descriptor">
                {dragOver ? 'Отпустите для загрузки' : 'Перетащите или нажмите для выбора'}
              </p>
            </div>
          </button>
        </>
      )}

      {/* Files list */}
      {loading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 size={20} className="animate-spin text-muted-foreground" />
        </div>
      ) : files.length > 0 ? (
        <div className="space-y-4">
          {taskFiles.length > 0 && (
            <section className="space-y-2">
              <div>
                <p className="typo-section-label">Файлы из задач</p>
                <p className="typo-descriptor text-muted-foreground">Материалы, загруженные инженерами, монтажниками и монтажной бригадой.</p>
              </div>
              {renderFileGroup(taskFiles)}
            </section>
          )}
          {projectFiles.length > 0 && <section className="space-y-2">{taskFiles.length > 0 && <p className="typo-section-label">Файлы проекта</p>}{renderFileGroup(projectFiles)}</section>}
        </div>
      ) : (
        <div className="text-center py-8 text-muted-foreground text-sm">Нет файлов</div>
      )}

      <Dialog open={!!previewUrl} onOpenChange={(o) => !o && setPreviewUrl(null)}>
        <DialogContent className="max-w-5xl p-0 bg-transparent border-0 shadow-none">
          {previewUrl && (
            <img
              src={previewUrl}
              alt="preview"
              className="w-full h-auto max-h-[85vh] object-contain rounded-lg"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
