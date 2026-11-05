import { useState } from 'react';
import { Check, Copy, ExternalLink, FolderOpen, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Project } from '@/types/project';

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
  readOnly?: boolean;
}

/** Ссылка на папку проекта на сервере организации — только хранение пути. */
export function ProjectFolderCard({ project, onProjectUpdate, readOnly }: Props) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(project.project_folder_url || '');
  const saved = (project.project_folder_url || '').trim();

  // UNC-путь или локальный диск браузер открыть не может — только копирование.
  const canOpen = /^https?:\/\//i.test(saved) || /^file:\/\//i.test(saved);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(saved);
      toast.success('Путь скопирован');
    } catch {
      toast.error('Не удалось скопировать путь');
    }
  };

  const startEdit = () => {
    setValue(saved);
    setEditing(true);
  };

  const save = () => {
    setEditing(false);
    onProjectUpdate?.({ project_folder_url: value.trim() || undefined });
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FolderOpen size={14} className="text-muted-foreground" />
          <h4 className="typo-section-label">Папка проекта</h4>
        </div>
        {!readOnly && !editing && (
          <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-muted-foreground" onClick={startEdit}>
            <Pencil size={12} /> {saved ? 'Изменить' : 'Указать'}
          </Button>
        )}
        {!readOnly && editing && (
          <Button variant="default" size="sm" className="h-7 gap-1.5" onClick={save}>
            <Check size={12} /> Сохранить
          </Button>
        )}
      </div>

      {editing ? (
        <Input
          autoFocus
          className="h-8 text-sm"
          placeholder="\\server\projects\R-3\... или https://..."
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') save();
            if (event.key === 'Escape') setEditing(false);
          }}
        />
      ) : saved ? (
        <div className="flex items-start gap-2">
          <span className="min-w-0 flex-1 break-all rounded-md bg-muted/50 px-2.5 py-1.5 font-mono text-xs text-foreground">
            {saved}
          </span>
          <div className="flex shrink-0 items-center">
            {canOpen && (
              <Button variant="ghost" size="icon" className="h-7 w-7" asChild>
                <a href={saved} target="_blank" rel="noreferrer" title="Открыть папку">
                  <ExternalLink size={13} />
                </a>
              </Button>
            )}
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={copy} title="Скопировать путь">
              <Copy size={13} />
            </Button>
          </div>
        </div>
      ) : (
        <p className="typo-descriptor">Не указана</p>
      )}

      {saved && !canOpen && (
        <p className="mt-1.5 typo-descriptor text-muted-foreground">
          Сетевой путь нельзя открыть в браузере — используйте копирование.
        </p>
      )}
    </div>
  );
}
