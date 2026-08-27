import { useState, useEffect, useRef, forwardRef, useImperativeHandle } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Send } from 'lucide-react';
import { useRole, ROLE_LABELS } from '@/contexts/RoleContext';
import { cn } from '@/lib/utils';
import { commentsApi } from '@/services/api-extended';

export interface ProjectComment {
  id: string;
  author_role: string;
  author_name: string;
  text: string;
  created_at: string;
  task_id?: number | null;
  task_title?: string;
}

export interface ProjectCommentsHandle {
  scrollIntoView: () => void;
}

function normalizeBackendDate(dateStr: string): string {
  if (!dateStr) return dateStr;
  if (dateStr.includes('T') || /Z$|[+-]\d{2}:?\d{2}$/.test(dateStr)) return dateStr;
  return `${dateStr.replace(' ', 'T')}Z`;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(normalizeBackendDate(dateStr)).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'только что';
  if (mins < 60) return `${mins} мин. назад`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ч. назад`;
  const days = Math.floor(hours / 24);
  return `${days} дн. назад`;
}

interface ProjectCommentsProps {
  projectId: string;
  readOnly?: boolean;
}

export const ProjectComments = forwardRef<ProjectCommentsHandle, ProjectCommentsProps>(
  function ProjectComments({ projectId, readOnly }, ref) {
  const { role } = useRole();
  const [comments, setComments] = useState<ProjectComment[]>([]);
  const [text, setText] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useImperativeHandle(ref, () => ({
    scrollIntoView: () => {
      containerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
  }));

  // Load ALL comments for this project (including task comments)
  useEffect(() => {
    commentsApi.getByProject(projectId).then((data) => {
      setComments(data.map((c: any) => ({
        id: String(c.id),
        author_role: c.author_role || '',
        author_name: c.author_name || '',
        text: c.text || '',
        created_at: normalizeBackendDate(c.created_at || ''),
        task_id: c.task_id || null,
        task_title: c.task_title || null,
      })));
    }).catch(() => {});
  }, [projectId]);

  const handleSubmit = async () => {
    if (!text.trim()) return;
    const authorName = ROLE_LABELS[role];
    const newComment: ProjectComment = {
      id: crypto.randomUUID(),
      author_role: role,
      author_name: authorName,
      text: text.trim(),
      created_at: new Date().toISOString(),
    };

    setComments(prev => [...prev, newComment]);
    setText('');

    try {
      const saved = await commentsApi.create({
        project_id: projectId,
        author_name: authorName,
        author_role: role,
        text: newComment.text,
      });
      setComments(prev => prev.map(c => c.id === newComment.id ? {
        ...c,
        id: String(saved.id || c.id),
        created_at: normalizeBackendDate(saved.created_at || c.created_at),
      } : c));
    } catch {
      // keep optimistic
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div ref={containerRef} className="flex flex-col gap-3">
      <p className="typo-section-label">Комментарии ({comments.length})</p>

      {comments.length > 0 && (
        <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto">
          {comments.map((c) => (
            <div key={c.id} className="rounded-lg bg-muted/50 px-3 py-2">
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-accent flex items-center justify-center shrink-0">
                    <span className="text-[10px] font-medium text-accent-foreground">
                      {c.author_name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                    </span>
                  </div>
                  <span className="typo-descriptor font-medium text-foreground">{c.author_name}</span>
                  {(c.task_title || c.task_id) && (
                    <span className="typo-descriptor text-primary/70 italic">
                      · задача {c.task_title ? `«${c.task_title}»` : `#${c.task_id}`}
                    </span>
                  )}
                </div>
                <span className="typo-descriptor text-muted-foreground shrink-0">{timeAgo(c.created_at)}</span>
              </div>
              <p className="typo-descriptor text-foreground whitespace-pre-wrap pl-8">{c.text}</p>
            </div>
          ))}
        </div>
      )}

      {!readOnly && (
        <div className="flex gap-2">
          <Textarea
            placeholder="Написать комментарий..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            className="min-h-[40px] max-h-[100px] resize-none text-sm"
            rows={1}
          />
          <Button
            size="icon"
            variant="ghost"
            className={cn('shrink-0 h-10 w-10', text.trim() && 'text-primary')}
            disabled={!text.trim()}
            onClick={handleSubmit}
          >
            <Send size={16} />
          </Button>
        </div>
      )}
    </div>
  );
});
