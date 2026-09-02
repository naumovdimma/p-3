import { useState, useEffect, useRef, useCallback } from 'react';
import { Project } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import {
  Upload, FileText, Image, Video, Trash2, Loader2, FolderPlus, FolderOpen, MoveDown,
} from 'lucide-react';
import { toast } from 'sonner';
import { filesApi } from '@/services/api';
import { cn } from '@/lib/utils';
import { resolveBackendAssetUrl } from '@/services/asset-url';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { CreateDocumentFolderDialog } from './CreateDocumentFolderDialog';
import { DocumentFolderCard } from './DocumentFolderCard';
import { DocumentFolder } from './document-folders';
import { documentFoldersApi } from '@/services/document-folders-api';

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
  folder_id?: number | string | null;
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

function FileRow({ file, onDelete, readOnly, onDragEnd }: { file: BackendFile; onDelete: (id: number) => void; readOnly?: boolean; onDragEnd?: () => void }) {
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
      draggable
      onDragStart={(event) => { event.dataTransfer.setData('application/x-document-file', String(file.id)); }}
      onDragEnd={onDragEnd}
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
  const [folders, setFolders] = useState<DocumentFolder[]>([]);
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [folderToDelete, setFolderToDelete] = useState<DocumentFolder | null>(null);
  const [folderDragOver, setFolderDragOver] = useState<string | null>(null);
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

  useEffect(() => {
    let cancelled = false;
    Promise.all([documentFoldersApi.getByProject(project.id), filesApi.getByProject(project.id)]).then(([folderData, fileData]) => {
      if (cancelled) return;
      setFolders(folderData.map(folder => ({ id: String(folder.id), name: folder.name })));
      setAssignments(Object.fromEntries((fileData as BackendFile[]).filter(file => file.folder_id != null).map(file => [String(file.id), String(file.folder_id)])));
    }).catch(() => { /* the files request below still controls the visible loading state */ });
    setSelectedFolderId(null);
    return () => { cancelled = true; };
  }, [project.id]);

  const saveFolderState = useCallback((nextFolders: DocumentFolder[], nextAssignments: Record<string, string>) => {
    setFolders(nextFolders);
    setAssignments(nextAssignments);
  }, []);

  const createFolder = async (name: string) => {
    try {
      const folder = await documentFoldersApi.create(project.id, name);
      const normalized = { id: String(folder.id), name: folder.name };
      saveFolderState([...folders, normalized], assignments);
      setSelectedFolderId(normalized.id);
      toast.success(`Папка «${name}» создана`);
    } catch { toast.error('Не удалось создать папку'); }
  };

  const moveFileToFolder = async (fileId: string, folderId: string | null) => {
    try {
      await documentFoldersApi.moveFile(fileId, folderId);
      const next = { ...assignments };
      if (folderId) next[fileId] = folderId; else delete next[fileId];
      saveFolderState(folders, next);
      const folderName = folders.find((folder) => folder.id === folderId)?.name;
      toast.success(folderName ? `Файл перемещён в «${folderName}»` : 'Файл убран из папки');
    } catch { toast.error('Не удалось переместить файл'); }
    setFolderDragOver(null);
  };

  const deleteFolder = async () => {
    if (!folderToDelete) return;
    const folder = folderToDelete;
    try {
      await documentFoldersApi.delete(folder.id);
      setFolders((current) => current.filter((item) => item.id !== folder.id));
      setAssignments((current) => Object.fromEntries(Object.entries(current).filter(([, value]) => value !== folder.id)));
      if (selectedFolderId === folder.id) setSelectedFolderId(null);
      toast.success(`Папка «${folder.name}» удалена. Файлы перемещены вне папок`);
    } catch {
      toast.error('Не удалось удалить папку');
    } finally {
      setFolderToDelete(null);
    }
  };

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

  const uploadFiles = useCallback(async (fileList: FileList | File[]) => {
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
  }, [loadFiles, project.id]);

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
  }, [uploadFiles]);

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

  const visibleFiles = selectedFolderId
    ? files.filter((file) => assignments[String(file.id)] === selectedFolderId)
    : files.filter((file) => !assignments[String(file.id)]);
  const selectedFolder = folders.find((folder) => folder.id === selectedFolderId);
  const unfiledCount = files.filter((file) => !assignments[String(file.id)]).length;

  const renderFileGroup = (group: BackendFile[]) => {
    const nonImages = group.filter((file) => !file.mime_type?.startsWith('image/'));
    const images = group.filter((file) => file.mime_type?.startsWith('image/'));
    return (
      <>
        {nonImages.length > 0 && (
          <div className="space-y-1">
            {nonImages.map(file => <FileRow key={file.id} file={file} onDelete={handleDelete} readOnly={readOnly} onDragEnd={() => setFolderDragOver(null)} />)}
          </div>
        )}
        {images.length > 0 && (
          <div>
            <p className="typo-section-label mb-2">Изображения</p>
            <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-2">
              {images.map(img => {
                const url = resolveBackendAssetUrl(img.path) || '#';
                return (
                  <div key={img.id} draggable={!readOnly} onDragStart={(event) => { event.dataTransfer.setData('application/x-document-file', String(img.id)); }} onDragEnd={() => setFolderDragOver(null)} className="group relative aspect-square rounded-lg overflow-hidden bg-muted border border-border hover:border-primary/50 transition-colors cursor-pointer" title={img.original_name} onClick={() => setPreviewUrl(url)}>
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
          <input ref={inputRef} type="file" multiple className="hidden" onChange={(e) => { if (e.target.files) uploadFiles(e.target.files); e.target.value = ''; }} />
          <button
            className={cn('w-full flex flex-col items-center gap-2 p-6 rounded-xl border-2 border-dashed transition-colors cursor-pointer', dragOver ? 'border-primary bg-primary/5' : 'border-border bg-muted/20 hover:bg-muted/40 hover:border-primary/30', uploading && 'pointer-events-none opacity-60')}
            onClick={() => inputRef.current?.click()} onDrop={handleDrop} onDragOver={handleDragOver} onDragLeave={handleDragLeave}
          >
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">{uploading ? <Loader2 size={20} className="text-primary animate-spin" /> : <Upload size={20} className="text-primary" />}</div>
            <div className="text-center"><p className="text-sm font-medium text-foreground">{uploading ? 'Загрузка...' : 'Загрузить файл'}</p><p className="typo-descriptor">{dragOver ? 'Отпустите для загрузки' : 'Перетащите или нажмите для выбора'}</p></div>
          </button>
        </>
      )}

      {/* Files list */}
      {loading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 size={20} className="animate-spin text-muted-foreground" />
        </div>
      ) : files.length > 0 || folders.length > 0 ? (
        <div className="space-y-4">
          {!readOnly && (
            <div className="flex items-center justify-between gap-3">
              <div><p className="typo-section-label">Папки и расположение файлов</p><p className="typo-descriptor">Выберите папку, чтобы открыть её содержимое, или перетащите файл на нужную drop-зону.</p></div>
              <Button variant="outline" size="sm" className="shrink-0 gap-2" onClick={() => setCreateFolderOpen(true)}><FolderPlus size={15} />Новая папка</Button>
            </div>
          )}
          {folders.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {folders.map((folder) => <DocumentFolderCard key={folder.id} folder={folder} fileCount={files.filter((file) => assignments[String(file.id)] === folder.id).length} active={selectedFolderId === folder.id} isDropTarget={folderDragOver === folder.id} onClick={() => setSelectedFolderId(selectedFolderId === folder.id ? null : folder.id)} onDragOver={() => setFolderDragOver(folder.id)} onDropFile={(fileId) => moveFileToFolder(fileId, folder.id)} onDelete={() => setFolderToDelete(folder)} readOnly={readOnly} />)}
            </div>
          )}
          {!readOnly && <button type="button" className={cn('w-full rounded-xl border border-dashed px-4 py-3 text-left transition-colors', folderDragOver === 'unfiled' ? 'border-primary bg-primary/10 ring-2 ring-primary/20' : 'border-border bg-muted/20 hover:border-primary/40')} onClick={() => setSelectedFolderId(null)} onDragOver={(event) => { event.preventDefault(); setFolderDragOver('unfiled'); }} onDragLeave={() => setFolderDragOver(null)} onDrop={(event) => { event.preventDefault(); const fileId = event.dataTransfer.getData('application/x-document-file'); if (fileId) moveFileToFolder(fileId, null); }}><span className="flex items-center gap-2 text-sm font-medium"><MoveDown size={16} className="text-primary" />Вне папок <span className="text-muted-foreground font-normal">· {unfiledCount} {unfiledCount === 1 ? 'файл' : 'файлов'}</span></span><span className="block pl-6 typo-descriptor">Перетащите сюда файл, чтобы убрать его из папки</span></button>}
          <div className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2 text-sm"><FolderOpen size={16} className="text-primary" /><span className="text-muted-foreground">Текущее расположение:</span><strong>{selectedFolder ? `Папки / ${selectedFolder.name}` : 'Вне папок'}</strong></div>
          {visibleFiles.length > 0 && <section className="space-y-2"><p className="typo-section-label">Файлы</p>{renderFileGroup(visibleFiles)}</section>}
          {visibleFiles.length === 0 && <p className="rounded-lg border border-dashed border-border py-6 text-center text-sm text-muted-foreground">{selectedFolder ? `В папке «${selectedFolder.name}» пока нет файлов` : 'Вне папок пока нет файлов'}</p>}
        </div>
      ) : (
        <div className="space-y-4">
          {!readOnly && <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-border p-4"><div className="text-left"><p className="text-sm font-medium text-foreground">Организуйте документы по папкам</p><p className="typo-descriptor">Создайте первую папку — потом сюда можно будет перетащить файлы.</p></div><Button variant="outline" size="sm" className="shrink-0 gap-2" onClick={() => setCreateFolderOpen(true)}><FolderPlus size={15} />Новая папка</Button></div>}
          <div className="text-center py-4 text-muted-foreground text-sm">Нет файлов</div>
        </div>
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
      <CreateDocumentFolderDialog open={createFolderOpen} onOpenChange={setCreateFolderOpen} onCreate={createFolder} />
      <AlertDialog open={!!folderToDelete} onOpenChange={(open) => !open && setFolderToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить папку «{folderToDelete?.name}»?</AlertDialogTitle>
            <AlertDialogDescription>Папка будет удалена, а все её файлы останутся в проекте и перейдут в раздел «Вне папок».</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Отмена</AlertDialogCancel><AlertDialogAction onClick={deleteFolder}>Удалить папку</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
