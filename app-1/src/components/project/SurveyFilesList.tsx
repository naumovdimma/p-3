import { Download, ExternalLink, FileImage, FileText, FileVideo, Loader2 } from 'lucide-react';
import { getExtFromName, ProjectFile } from '@/hooks/useProjectFiles';
import { resolveBackendAssetUrl } from '@/services/asset-url';

function fileIcon(file: ProjectFile) {
  const ext = getExtFromName(file.original_name);
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'svg', 'bmp'].includes(ext || '')) return <FileImage size={15} />;
  if (['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext || '')) return <FileVideo size={15} />;
  return <FileText size={15} />;
}

function fileSize(size?: number) {
  if (!size) return undefined;
  if (size < 1024) return `${size} Б`;
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} КБ`;
  return `${(size / (1024 * 1024)).toFixed(1)} МБ`;
}

export function SurveyFilesList({ files, loading }: { files: ProjectFile[]; loading?: boolean }) {
  if (loading) {
    return <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground"><Loader2 size={14} className="animate-spin" /> Загрузка файлов…</div>;
  }

  if (files.length === 0) {
    return <p className="rounded-lg border border-dashed border-border bg-muted/20 px-3 py-3 text-sm text-muted-foreground">Инженер ещё не прикрепил файлы к задаче обследования.</p>;
  }

  return (
    <div className="space-y-1.5">
      {files.map((file) => {
        const url = resolveBackendAssetUrl(file.path);
        const metadata = [file.mime_type, fileSize(file.size)].filter(Boolean).join(' · ');
        return (
          <div key={file.id} className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5 group">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">{fileIcon(file)}</div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-foreground" title={file.original_name}>{file.original_name}</p>
              {metadata && <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{metadata}</p>}
            </div>
            {url && <div className="flex shrink-0 items-center gap-1">
              <a href={url} target="_blank" rel="noopener noreferrer" className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" title="Открыть">
                <ExternalLink size={14} />
              </a>
              <a href={url} download={file.original_name} className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" title="Скачать">
                <Download size={14} />
              </a>
            </div>}
          </div>
        );
      })}
    </div>
  );
}
