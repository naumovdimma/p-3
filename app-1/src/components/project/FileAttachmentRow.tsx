import { useRef, useState, useMemo } from 'react';
import { cn } from '@/lib/utils';
import { Upload, Trash2, FileText, FileImage, FileVideo, Link2, Loader2, Download, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { filesApi } from '@/services/api';
import { useProjectFiles, getExtFromName, ProjectFile } from '@/hooks/useProjectFiles';
import { resolveBackendAssetUrl } from '@/services/asset-url';
import { contractFileUploadErrorMessage } from '@/services/contract-save-error';

interface FileAttachmentRowProps {
  name: string;
  uploaded: boolean;
  /**
   * Called after a successful upload (or as a manual trigger when projectId/category are not provided).
   */
  onUpload: (uploaded?: { id: string; url: string; original_name: string }) => void;
  onDelete?: () => void;
  /** file extension hint for icon (used when no real file is found) */
  ext?: string;
  /** URL to open the file in a new tab (used when no real file is found) */
  url?: string;
  /** Enable real upload to backend. When set, clicking the upload button opens a file picker. */
  projectId?: string;
  /** Category / slot identifier on the backend (used to group on Documents tab). */
  category?: string;
  /** Allowed mime types for the file picker (e.g. 'application/pdf,image/*'). */
  accept?: string;
  /** When true, allow uploading multiple files in one click (defaults to false). */
  multiple?: boolean;
}

function getFileIcon(ext?: string) {
  if (!ext) return <FileText size={14} />;
  const e = ext.toLowerCase();
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'svg', 'bmp'].includes(e)) return <FileImage size={14} />;
  if (['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(e)) return <FileVideo size={14} />;
  if (['link', 'url'].includes(e)) return <Link2 size={14} />;
  return <FileText size={14} />;
}

function resolveUrl(url?: string): string | undefined {
  return resolveBackendAssetUrl(url);
}

export function FileAttachmentRow({
  name, uploaded, onUpload, onDelete, ext, url,
  projectId, category, accept, multiple = false,
}: FileAttachmentRowProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const realUploadEnabled = !!(projectId && category);
  const { files, refresh } = useProjectFiles(realUploadEnabled ? projectId : undefined);

  // Find the real backend file matching this category (latest first)
  const realFile: ProjectFile | undefined = useMemo(() => {
    if (!realUploadEnabled) return undefined;
    return files
      .filter((f) => f.category === category)
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))[0];
  }, [files, category, realUploadEnabled]);

  const triggerPicker = () => {
    if (!realUploadEnabled) {
      onUpload();
      return;
    }
    inputRef.current?.click();
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || !projectId || !category) return;
    setBusy(true);
    let lastResult: { id: string; url: string; original_name: string } | undefined;
    let success = 0;
    for (const file of Array.from(files)) {
      try {
        const res = await filesApi.upload(projectId, file, category);
        lastResult = { id: res.id, url: res.url, original_name: res.name };
        success++;
      } catch (e) {
        console.warn('[FileAttachmentRow] upload failed', e);
        toast.error(
          category === 'contract_draft' || category === 'contract_file_uploaded'
            ? contractFileUploadErrorMessage(e, file.name)
            : `Не удалось загрузить «${file.name}»`,
        );
      }
    }
    setBusy(false);
    if (success > 0) {
      toast.success(success === 1 ? 'Файл загружен' : `Загружено файлов: ${success}`);
      onUpload(lastResult);
      window.dispatchEvent(new CustomEvent('project-files-changed', { detail: { projectId } }));
      refresh(true);
    }
  };

  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (realFile && realUploadEnabled) {
      try {
        await filesApi.delete(String(realFile.id));
        toast.success('Файл удалён');
        window.dispatchEvent(new CustomEvent('project-files-changed', { detail: { projectId } }));
        refresh(true);
      } catch {
        toast.error('Не удалось удалить файл');
      }
    }
    onDelete?.();
  };

  // Determine display state
  const isUploaded = uploaded || !!realFile;

  if (!isUploaded) {
    return (
      <div
        role="button"
        tabIndex={busy ? -1 : 0}
        aria-disabled={busy || undefined}
        onClick={() => {
          if (!busy) triggerPicker();
        }}
        onKeyDown={(e) => {
          if (!busy && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            triggerPicker();
          }
        }}
        className={cn(
          'group flex items-center gap-3 py-2.5 px-3 rounded-lg border border-dashed border-border bg-muted/30',
          'cursor-pointer transition-colors hover:border-primary/50 hover:bg-accent/40',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
          busy && 'cursor-wait opacity-70',
        )}
      >
        <div className="shrink-0 flex items-center justify-center w-9 h-9 rounded-lg bg-muted transition-colors group-hover:bg-muted/80">
          {busy ? <Loader2 size={14} className="text-muted-foreground animate-spin" /> : <Upload size={14} className="text-muted-foreground" />}
        </div>
        <span className="typo-text flex-1 text-muted-foreground">{name}</span>
        {realUploadEnabled && (
          <input
            ref={inputRef}
            type="file"
            accept={accept}
            multiple={multiple}
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
        )}
      </div>
    );
  }

  // Use real file metadata if available, otherwise fall back to props
  const displayName = realFile?.original_name || name;
  const displayExt = realFile ? getExtFromName(realFile.original_name) : ext;
  const extLabel = (displayExt || 'FILE').toUpperCase();
  const resolvedUrl = resolveUrl(realFile?.path || url);
  const sizeKb = realFile?.size ? Math.max(1, Math.round(realFile.size / 1024)) : undefined;

  const handleClick = () => {
    if (resolvedUrl) {
      window.open(resolvedUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      onClick={handleClick}
      className={cn(
        'flex items-center gap-3 py-2.5 px-3 rounded-lg border border-border bg-card group',
        resolvedUrl && 'cursor-pointer hover:bg-accent/50 transition-colors',
      )}
    >
      <div className="shrink-0 flex items-center justify-center w-9 h-9 rounded-lg bg-primary/10 text-primary">
        {getFileIcon(displayExt)}
      </div>
      <div className="flex-1 min-w-0">
        <span className="typo-text text-foreground block truncate" title={displayName}>{displayName}</span>
        <span className="text-[11px] text-muted-foreground uppercase tracking-wider">
          {extLabel}{sizeKb ? ` · ${sizeKb} KB` : ''}
        </span>
      </div>
      <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
        {resolvedUrl && (
          <>
            <a
              href={resolvedUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="p-1.5 rounded-md hover:bg-accent transition-colors text-muted-foreground hover:text-foreground"
              title="Открыть в новой вкладке"
            >
              <ExternalLink size={14} />
            </a>
            <a
              href={resolvedUrl}
              download={displayName}
              onClick={(e) => e.stopPropagation()}
              className="p-1.5 rounded-md hover:bg-accent transition-colors text-muted-foreground hover:text-foreground"
              title="Скачать"
            >
              <Download size={14} />
            </a>
          </>
        )}
        {(onDelete || realFile) && (
          <button
            onClick={handleDelete}
            className="p-1.5 rounded-md hover:bg-destructive/10 transition-colors text-muted-foreground hover:text-destructive"
            title="Удалить"
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </div>
  );
}
