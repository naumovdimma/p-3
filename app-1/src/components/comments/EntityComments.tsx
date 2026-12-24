import {
  forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState,
} from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { GripHorizontal, RotateCcw, Send } from 'lucide-react';
import { useRole, ROLE_LABELS } from '@/contexts/RoleContext';
import { useAuth } from '@/contexts/AuthContext';
import { commentsApi, type CommentEntityType } from '@/services/api-extended';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export interface EntityCommentsHandle { scrollIntoView: () => void }
interface Props { entityType: CommentEntityType; entityId: string | number; readOnly?: boolean; label?: string }
interface CommentRow { id: string; author_name: string; text: string; created_at: string }

const STORAGE_KEY = 'crm:comments-panel-height';
const MIN_HEIGHT = 180;
const MAX_HEIGHT = 620;
const DEFAULT_HEIGHT = 320;

const normalize = (value: string) => value?.includes('T') ? value : `${value?.replace(' ', 'T')}Z`;
const relative = (value: string) => {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(normalize(value)).getTime()) / 60000));
  return minutes < 1 ? 'только что' : minutes < 60 ? `${minutes} мин. назад` : minutes < 1440 ? `${Math.floor(minutes / 60)} ч. назад` : `${Math.floor(minutes / 1440)} дн. назад`;
};

function readStoredHeight(storageKey: string): number {
  if (typeof window === 'undefined') return DEFAULT_HEIGHT;
  const parsed = Number(window.localStorage.getItem(storageKey));
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_HEIGHT;
  return Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, parsed));
}

export const EntityComments = forwardRef<EntityCommentsHandle, Props>(function EntityComments(
  { entityType, entityId, readOnly, label = 'Комментарии' },
  ref,
) {
  const { role } = useRole();
  const { user } = useAuth();
  const storageKey = `${STORAGE_KEY}:${user?.id ?? 'anon'}`;
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [height, setHeight] = useState<number>(() => readStoredHeight(storageKey));
  const [isDesktop, setIsDesktop] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startY: number; startHeight: number } | null>(null);

  useImperativeHandle(ref, () => ({
    scrollIntoView: () => containerRef.current?.scrollIntoView({ behavior: 'smooth' }),
  }));

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia('(min-width: 640px)');
    const sync = () => setIsDesktop(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  const load = useCallback(async () => {
    try {
      const rows = await commentsApi.getByTarget(entityType, entityId);
      setComments(rows.map((row) => ({
        ...row,
        id: String(row.id),
        created_at: normalize(row.created_at || ''),
      })));
      setError(null);
    } catch {
      setError('Не удалось загрузить комментарии. Повторите попытку.');
    }
  }, [entityType, entityId]);

  useEffect(() => { void load(); }, [load]);

  const submit = async () => {
    const value = text.trim();
    if (!value || sending || !role) return;
    setSending(true);
    setError(null);
    try {
      const saved = await commentsApi.create({
        entity_type: entityType,
        entity_id: entityId,
        author_name: ROLE_LABELS[role],
        author_role: role,
        text: value,
      });
      setComments((current) => [...current, {
        ...saved,
        id: String(saved.id),
        created_at: normalize(saved.created_at || new Date().toISOString()),
      }]);
      setText('');
    } catch {
      setError('Комментарий не сохранён. Проверьте доступ и повторите попытку.');
      toast.error('Не удалось сохранить комментарий');
    } finally {
      setSending(false);
    }
  };

  const startResize = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDesktop) return;
    event.preventDefault();
    dragRef.current = { startY: event.clientY, startHeight: height };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const resize = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return;
    const next = dragRef.current.startHeight + (event.clientY - dragRef.current.startY);
    setHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, next)));
  };

  const endResize = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // pointer capture may already be released
    }
    try {
      window.localStorage.setItem(storageKey, String(height));
    } catch {
      // storage can be unavailable in private mode
    }
  };

  return (
    <div ref={containerRef} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="typo-section-label">{label} ({comments.length})</p>
        {isDesktop && (
          <span className="typo-descriptor text-muted-foreground">
            Потяните за маркер, чтобы изменить высоту
          </span>
        )}
      </div>

      {isDesktop && (
        <button
          type="button"
          aria-label="Изменить высоту блока комментариев"
          title="Потяните, чтобы изменить высоту"
          onPointerDown={startResize}
          onPointerMove={resize}
          onPointerUp={endResize}
          onPointerCancel={endResize}
          className="group -my-1 flex h-4 w-full cursor-ns-resize touch-none items-center justify-center rounded text-muted-foreground hover:bg-muted/60"
        >
          <GripHorizontal size={16} className="opacity-60 group-hover:opacity-100" />
        </button>
      )}

      {error && (
        <div className="flex items-center justify-between rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <span>{error}</span>
          <Button variant="ghost" size="sm" onClick={() => void load()}>
            <RotateCcw size={14} className="mr-1" />Повторить
          </Button>
        </div>
      )}

      <div
        className={cn('flex min-h-0 flex-col gap-3', isDesktop && 'rounded-lg border border-border/60 p-2')}
        style={isDesktop ? { height } : undefined}
      >
        <div
          className={cn(
            'flex flex-col gap-2 overflow-y-auto scrollbar-thin',
            isDesktop ? 'min-h-0 flex-1' : 'max-h-[300px]',
          )}
        >
          {comments.length === 0 && (
            <p className="typo-descriptor text-muted-foreground">Комментариев пока нет</p>
          )}
          {comments.map((comment) => (
            <div key={comment.id} className="rounded-lg bg-muted/50 px-3 py-2">
              <div className="flex justify-between gap-2">
                <span className="typo-descriptor font-medium">{comment.author_name}</span>
                <span className="typo-descriptor text-muted-foreground">{relative(comment.created_at)}</span>
              </div>
              <p className="typo-descriptor whitespace-pre-wrap">{comment.text}</p>
            </div>
          ))}
        </div>

        {!readOnly && (
          <div className="flex gap-2">
            <Textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Написать комментарий..."
              disabled={sending}
              className="min-h-[40px] resize-none"
            />
            <Button size="icon" variant="ghost" disabled={!text.trim() || sending} onClick={() => void submit()}>
              <Send size={16} />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
});
