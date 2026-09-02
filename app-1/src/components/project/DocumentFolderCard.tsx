import { Folder, FolderOpen, MoveDown, Trash2 } from 'lucide-react';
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
  onDelete: () => void;
  readOnly?: boolean;
}

export function DocumentFolderCard({ folder, fileCount, active, onClick, onDropFile, onDragOver, isDropTarget, onDelete, readOnly }: DocumentFolderCardProps) {
  return (
    <div
      onClick={onClick}
      onDragOver={(event) => { event.preventDefault(); onDragOver(); }}
      onDrop={(event) => { event.preventDefault(); const fileId = event.dataTransfer.getData('application/x-document-file'); if (fileId) onDropFile(fileId); }}
      className={cn('relative flex items-center gap-3 rounded-xl border px-3 py-3 text-left transition-all', active ? 'border-primary bg-primary/10 shadow-sm' : 'border-border bg-card hover:border-primary/40 hover:bg-accent/40', isDropTarget && 'ring-2 ring-primary ring-offset-2 bg-primary/10')}
      aria-label={`Папка ${folder.name}, файлов: ${fileCount}`}
    >
      {active ? <FolderOpen size={20} className="text-primary shrink-0" /> : <Folder size={20} className="text-primary shrink-0" />}
      <button type="button" onClick={onClick} className="min-w-0 flex-1 text-left"><span className="block truncate text-sm font-medium">{folder.name}</span><span className="typo-descriptor">{fileCount} {fileCount === 1 ? 'файл' : 'файлов'}</span></button>
      {isDropTarget && <MoveDown size={16} className="text-primary shrink-0" aria-label="Отпустите файл здесь" />}
      {!readOnly && <button type="button" onClick={(event) => { event.stopPropagation(); onDelete(); }} className="shrink-0 rounded-md p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" aria-label={`Удалить папку ${folder.name}`} title="Удалить папку"><Trash2 size={16} /></button>}
    </div>
  );
}
