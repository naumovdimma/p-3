import { useState } from 'react';
import { Project, KanbanColumn } from '@/types/project';
import { cn } from '@/lib/utils';
import { KanbanCard } from './KanbanCard';
import { COLUMN_LABELS } from '@/types/kanban-guards';

interface KanbanColumnProps {
  column: KanbanColumn;
  projects: Project[];
  commentCounts?: Record<string, number>;
  onOpen: (project: Project) => void;
  onDragStart: (e: React.DragEvent, project: Project) => void;
  onDrop: (e: React.DragEvent, column: KanbanColumn) => void;
  onCommentClick?: (project: Project) => void;
}

export function KanbanColumnComponent({ column, projects, commentCounts, onOpen, onDragStart, onDrop, onCommentClick }: KanbanColumnProps) {
  const [dragOver, setDragOver] = useState(false);

  return (
    <div
      className={cn(
        'flex flex-col min-w-[250px] w-[250px] rounded-xl transition-colors',
        dragOver ? 'bg-primary/5' : 'bg-kanban-bg'
      )}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { setDragOver(false); onDrop(e, column); }}
    >
      {/* Column header */}
      <div className="flex items-center justify-between px-3 py-3">
        <div className="flex items-center gap-2">
          <h3 className="typo-section-label">
            {COLUMN_LABELS[column]}
          </h3>
          <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground font-medium" style={{ fontSize: '14px' }}>
            {projects.length}
          </span>
        </div>
      </div>

      {/* Cards */}
      <div className="flex-1 px-2 pb-2 space-y-2 overflow-y-auto min-h-0 scrollbar-thin">
        {projects.map(project => (
          <KanbanCard
            key={project.id}
            project={project}
            commentCount={commentCounts?.[project.id] || 0}
            onOpen={onOpen}
            onDragStart={onDragStart}
            onCommentClick={onCommentClick}
          />
        ))}
        {projects.length === 0 && (
          <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
            <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-2">
              <span className="text-lg">📋</span>
            </div>
            <p className="typo-descriptor">Нет проектов</p>
          </div>
        )}
      </div>
    </div>
  );
}
