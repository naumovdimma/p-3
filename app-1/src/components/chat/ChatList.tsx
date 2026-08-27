import { useMemo, useState } from 'react';
import { Search, Plus, Users as UsersIcon, MessageSquare } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Conversation } from '@/services/chat-data';

interface Props {
  conversations: Conversation[];
  activeId: number | null;
  onSelect: (id: number) => void;
  onNewChat: () => void;
}

function formatTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  const today = new Date();
  const sameDay =
    d.getDate() === today.getDate() &&
    d.getMonth() === today.getMonth() &&
    d.getFullYear() === today.getFullYear();
  if (sameDay) return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
}

export function ChatList({ conversations, activeId, onSelect, onNewChat }: Props) {
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(needle) ||
        c.subtitle?.toLowerCase().includes(needle) ||
        c.lastMessage?.text.toLowerCase().includes(needle),
    );
  }, [conversations, q]);

  return (
    <div className="flex h-full w-full min-w-0 min-h-0 flex-col border-r border-border bg-card">
      <div className="p-3 border-b border-border space-y-2 shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="typo-h2 flex-1">Чаты</h2>
          <Button size="sm" variant="ghost" className="h-8 w-8 p-0" onClick={onNewChat} title="Новый чат">
            <Plus size={16} />
          </Button>
        </div>
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Поиск по чатам"
            className="h-9 pl-8 text-sm"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {filtered.length === 0 && (
          <div className="p-6 text-center text-sm text-muted-foreground">Ничего не найдено</div>
        )}
        {filtered.map((c) => {
          const active = c.id === activeId;
          const Icon = c.kind === 'group' ? UsersIcon : MessageSquare;
          return (
            <button
              key={c.id}
              onClick={() => onSelect(c.id)}
              className={cn(
                'w-full text-left px-3 py-2.5 flex gap-3 items-start border-b border-border/50 transition-colors',
                active ? 'bg-accent' : 'hover:bg-accent/50',
              )}
            >
              <div
                className={cn(
                  'w-9 h-9 rounded-full flex items-center justify-center shrink-0',
                  c.kind === 'group' ? 'bg-primary/10 text-primary' : 'bg-muted text-foreground',
                )}
              >
                <Icon size={16} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-medium truncate flex-1">{c.title}</span>
                  <span className="text-xs text-muted-foreground shrink-0">
                    {formatTime(c.lastMessage?.createdAt || c.createdAt)}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs text-muted-foreground truncate flex-1">
                    {c.lastMessage?.text || c.subtitle || 'Нет сообщений'}
                  </span>
                  {c.unread > 0 && (
                    <span className="shrink-0 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-destructive text-destructive-foreground text-[11px] font-medium">
                      {c.unread}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
