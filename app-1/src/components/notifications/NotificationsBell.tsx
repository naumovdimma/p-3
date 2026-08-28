import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from '@/lib/router-compat';
import { Bell, CheckCheck, MessageSquare, ListTodo, X, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAuth } from '@/contexts/AuthContext';
import { notificationsApi, type NotificationItem } from '@/services/notifications';
import { cn } from '@/lib/utils';

const POLL_MS = 20_000;

function parseServerDate(s: string): Date | null {
  if (!s) return null;
  // Accept ISO with Z (preferred) and legacy "YYYY-MM-DD HH:MM:SS" (treat as UTC).
  let iso = s;
  if (!/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) {
    iso = s.replace(' ', 'T') + 'Z';
  }
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d;
}

function formatTime(iso: string): string {
  const d = parseServerDate(iso);
  if (!d) return '';
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const m = Math.floor(diffMs / 60000);
  if (m < 1) return 'только что';
  if (m < 60) return `${m} мин назад`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ч назад`;
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

function iconFor(type: string) {
  if (type === 'chat_message') return <MessageSquare size={16} className="text-primary" />;
  if (type === 'task_assigned') return <ListTodo size={16} className="text-primary" />;
  return <Bell size={16} className="text-primary" />;
}

export function NotificationsBell() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const failedRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await notificationsApi.list(false, 20);
      setItems(res.items);
      setUnread(res.unread_count);
      failedRef.current = false;
    } catch (e) {
      if (!failedRef.current) {
        console.warn('[notifications] list failed', e);
        failedRef.current = true;
      }
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      setItems([]);
      setUnread(0);
      return;
    }
    void refresh();
    const t = window.setInterval(refresh, POLL_MS);
    return () => window.clearInterval(t);
  }, [isAuthenticated, refresh]);

  const handleItemClick = async (n: NotificationItem) => {
    let navigationSucceeded = true;
    if (n.link) {
      try {
        await navigate(n.link);
      } catch (e) {
        navigationSucceeded = false;
        console.warn('[notifications] navigation failed', e);
      }
    }
    if (!navigationSucceeded) return;
    if (!n.is_read) {
      try {
        await notificationsApi.markRead(n.id);
      } catch (e) {
        console.warn('[notifications] markRead failed', e);
      }
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
      setUnread((u) => Math.max(0, u - 1));
    }
    setOpen(false);
  };

  const handleMarkAll = async () => {
    try {
      await notificationsApi.markAllRead();
      setItems((prev) => prev.map((x) => ({ ...x, is_read: true })));
      setUnread(0);
    } catch (e) {
      console.warn('[notifications] markAllRead failed', e);
    }
  };

  const handleRemove = async (e: React.MouseEvent, n: NotificationItem) => {
    e.stopPropagation();
    const wasUnread = !n.is_read;
    setItems((prev) => prev.filter((x) => x.id !== n.id));
    if (wasUnread) setUnread((u) => Math.max(0, u - 1));
    try {
      await notificationsApi.remove(n.id);
    } catch (err) {
      console.warn('[notifications] remove failed', err);
      void refresh();
    }
  };

  const handleClearAll = async () => {
    setItems([]);
    setUnread(0);
    try {
      await notificationsApi.clearAll();
    } catch (err) {
      console.warn('[notifications] clearAll failed', err);
      void refresh();
    }
  };

  if (!isAuthenticated) return null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-muted-foreground hover:text-foreground relative"
          aria-label="Уведомления"
        >
          <Bell size={18} />
          {unread > 0 && (
            <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-semibold flex items-center justify-center">
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between px-3 py-2 border-b border-border gap-1">
          <span className="typo-h3">Уведомления</span>
          <div className="flex items-center gap-1">
            {unread > 0 && (
              <Button variant="ghost" size="sm" className="h-7 text-xs gap-1" onClick={handleMarkAll}>
                <CheckCheck size={14} />
                Прочитать
              </Button>
            )}
            {items.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs gap-1 text-muted-foreground hover:text-destructive"
                onClick={handleClearAll}
                title="Очистить все"
              >
                <Trash2 size={14} />
              </Button>
            )}
          </div>
        </div>
        <ScrollArea className="max-h-[420px]">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center typo-descriptor text-muted-foreground">
              Нет уведомлений
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((n) => (
                <li key={n.id} className="group relative">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => handleItemClick(n)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        void handleItemClick(n);
                      }
                    }}
                    className={cn(
                      'w-full text-left px-3 py-2.5 pr-9 hover:bg-accent transition-colors flex gap-3 items-start cursor-pointer',
                      !n.is_read && 'bg-primary/5',
                    )}
                  >
                    <div className="mt-0.5 shrink-0">{iconFor(n.type)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start gap-2">
                        <span className={cn('typo-text truncate', !n.is_read && 'font-medium')}>
                          {n.title}
                        </span>
                        {!n.is_read && (
                          <span className="mt-1.5 h-2 w-2 rounded-full bg-primary shrink-0" />
                        )}
                      </div>
                      {n.body && (
                        <div className="typo-descriptor text-muted-foreground truncate">
                          {n.body}
                        </div>
                      )}
                      <div className="typo-descriptor text-muted-foreground/70 mt-0.5">
                        {formatTime(n.created_at)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleRemove(e, n)}
                    aria-label="Удалить уведомление"
                    className="absolute top-1.5 right-1.5 h-6 w-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
