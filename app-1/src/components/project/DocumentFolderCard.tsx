import { Folder, FolderOpen, MoveDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { DocumentFolder } from './document-folders';

interface DocumentFolderCardProps {
  folder: DocumentFolder;
  fileCount: number;
  active: boolean;
  onClick: () => void;
  onDropFile: (fileId: string) => void;
  onDragOver: () => void;
  isDropTarget?: boolean;
}

export function DocumentFolderCard({ folder, fileCount, active, onClick, onDropFile, onDragOver, isDropTarget }: DocumentFolderCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      onDragOver={(event) => { event.preventDefault(); onDragOver(); }}
      onDrop={(event) => { event.preventDefault(); const fileId = event.dataTransfer.getData('application/x-document-file'); if (fileId) onDropFile(fileId); }}
      className={cn('relative flex items-center gap-3 rounded-xl border px-3 py-3 text-left transition-all', active ? 'border-primary bg-primary/10 shadow-sm' : 'border-border bg-card hover:border-primary/40 hover:bg-accent/40', isDropTarget && 'ring-2 ring-primary ring-offset-2 bg-primary/10')}
      aria-label={`Папка ${folder.name}, файлов: ${fileCount}`}
    >
      {active ? <FolderOpen size={20} className="text-primary shrink-0" /> : <Folder size={20} className="text-primary shrink-0" />}
      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{folder.name}</span><span className="typo-descriptor">{fileCount} {fileCount === 1 ? 'файл' : 'файлов'}</span></span>
      {isDropTarget && <MoveDown size={16} className="text-primary shrink-0" aria-label="Отпустите файл здесь" />}
    </button>
  );
}
