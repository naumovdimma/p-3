import { useEffect, useMemo, useRef, useState } from 'react';
import { Paperclip, Send, X, Users as UsersIcon, MessageSquare, FileText, Info, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  CURRENT_USER_ID,
  getUser,
  listMessages,
  markRead,
  sendMessage,
  subscribeChat,
  uploadAttachment,
  type ChatAttachment,
  type Conversation,
} from '@/services/chat-data';
import { resolveBackendAssetUrl } from '@/services/asset-url';

interface Props {
  conversation: Conversation | null;
  onChanged: () => void;
  onToggleInfo?: () => void;
  infoOpen?: boolean;
  onBack?: () => void;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('ru-RU', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' });
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / 1024 / 1024).toFixed(1)} МБ`;
}

// Palette of distinct, readable name colors for group chats (HSL, works on light bubble bg)
const NAME_COLORS = [
  'hsl(0 70% 45%)',     // red
  'hsl(140 55% 35%)',   // green
  'hsl(220 70% 50%)',   // blue
  'hsl(280 55% 45%)',   // purple
  'hsl(25 85% 45%)',    // orange
  'hsl(190 70% 38%)',   // teal
  'hsl(330 60% 45%)',   // pink
  'hsl(45 80% 38%)',    // amber
];

function buildAuthorColorMap(authorIds: Array<string | number>): Map<string, string> {
  const map = new Map<string, string>();
  let i = 0;
  for (const id of authorIds) {
    const key = String(id);
    if (map.has(key)) continue;
    map.set(key, NAME_COLORS[i % NAME_COLORS.length]);
    i++;
  }
  return map;
}

export function ChatThread({ conversation, onChanged, onToggleInfo, infoOpen, onBack }: Props) {
  const [text, setText] = useState('');
  const [pending, setPending] = useState<ChatAttachment[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Tick increments on every chat-data emit, forcing messages to re-read from cache.
  const [tick, setTick] = useState(0);
  useEffect(() => subscribeChat(() => setTick((t) => t + 1)), []);

  const messages = useMemo(
    () => (conversation ? listMessages(conversation.id) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conversation?.id, tick],
  );

  // Assign distinct colors to authors in order of first appearance
  const authorColors = useMemo(
    () => buildAuthorColorMap(messages.map((m) => m.authorId)),
    [messages],
  );

  const conversationId = conversation?.id;
  useEffect(() => {
    if (conversationId) markRead(conversationId);
  }, [conversationId, conversation?.lastMessage?.id]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages.length, conversation?.id]);

  if (!conversation) {
    return (
      <div className="flex-1 flex items-center justify-center bg-background">
        <div className="text-center text-muted-foreground">
          <MessageSquare size={32} className="mx-auto mb-3 opacity-40" />
          <div className="text-sm">Выберите чат, чтобы начать переписку</div>
        </div>
      </div>
    );
  }

  const Icon = conversation.kind === 'group' ? UsersIcon : MessageSquare;
  const participantsLabel =
    conversation.kind === 'group'
      ? `${conversation.participantIds.length} участников`
      : conversation.subtitle || '';

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const arr = Array.from(files);
    if (fileRef.current) fileRef.current.value = '';
    for (const f of arr) {
      try {
        const att = await uploadAttachment(f);
        setPending((p) => [...p, att]);
      } catch (e) {
        console.error('[chat] upload failed', e);
        toast.error(`Не удалось загрузить файл «${f.name}»: ${(e as Error).message}`);
      }
    }
  };

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed && pending.length === 0) return;
    const attachmentsToSend = pending;
    setText('');
    setPending([]);
    try {
      await sendMessage(conversation.id, trimmed, attachmentsToSend);
      onChanged();
    } catch (e) {
      console.error('[chat] send failed', e);
      toast.error('Не удалось отправить сообщение');
      setText(trimmed);
      setPending(attachmentsToSend);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-background min-w-0">
      {/* Header */}
      <div className="h-14 px-3 md:px-4 border-b border-border bg-card flex items-center gap-2 md:gap-3 shrink-0">
        {onBack && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0 md:hidden -ml-1"
            onClick={onBack}
            aria-label="Назад"
          >
            <ArrowLeft size={18} />
          </Button>
        )}
        <div
          className={cn(
            'w-9 h-9 rounded-full flex items-center justify-center shrink-0',
            conversation.kind === 'group' ? 'bg-primary/10 text-primary' : 'bg-muted text-foreground',
          )}
        >
          <Icon size={16} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold truncate">{conversation.title}</div>
          <div className="text-xs text-muted-foreground truncate">{participantsLabel}</div>
        </div>
        {onToggleInfo && (
          <Button
            variant={infoOpen ? 'secondary' : 'ghost'}
            size="icon"
            className="h-8 w-8 shrink-0"
            onClick={onToggleInfo}
            title="Информация о чате"
          >
            <Info size={16} />
          </Button>
        )}
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <div className="text-center text-sm text-muted-foreground py-10">Сообщений пока нет</div>
        )}
        {messages.map((m) => {
          const isMine = m.authorId === CURRENT_USER_ID;
          const author = getUser(m.authorId);
          const showName = !isMine && conversation.kind === 'group';
          const nameColor = showName ? authorColors.get(String(m.authorId)) : undefined;
          return (
            <div key={m.id} className={cn('flex', isMine ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[70%] flex flex-col gap-1', isMine ? 'items-end' : 'items-start')}>
                <div
                  className={cn(
                    'rounded-2xl px-3.5 py-2 text-sm break-words',
                    isMine
                      ? 'bg-primary text-primary-foreground rounded-br-sm'
                      : 'bg-card border border-border rounded-bl-sm',
                  )}
                >
                  {showName && (
                    <div
                      className="text-xs font-semibold mb-0.5"
                      style={{ color: nameColor }}
                    >
                      {author?.name || 'Участник'}
                    </div>
                  )}
                  {m.text && <div className="whitespace-pre-wrap">{m.text}</div>}
                  {m.attachments.length > 0 && (
                    <div className={cn('flex flex-col gap-1.5', m.text && 'mt-2')}>
                      {m.attachments.map((a) => (
                        <a
                          key={a.id}
                          href={resolveBackendAssetUrl(a.url) || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            if (!a.url) {
                              e.preventDefault();
                              const w = window.open('', '_blank');
                              if (w) w.document.title = a.name;
                            }
                          }}
                          className={cn(
                            'flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors cursor-pointer',
                            isMine
                              ? 'bg-primary-foreground/15 hover:bg-primary-foreground/25'
                              : 'bg-muted hover:bg-muted/70',
                          )}
                        >
                          <FileText size={14} className="shrink-0 opacity-70" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium truncate underline-offset-2 hover:underline">{a.name}</div>
                            <div className={cn('text-[11px]', isMine ? 'opacity-80' : 'text-muted-foreground')}>
                              {formatSize(a.size)}
                            </div>
                          </div>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
                <span className="text-[11px] text-muted-foreground px-1">{formatDateTime(m.createdAt)}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Composer */}
      <div className="border-t border-border bg-card p-3 shrink-0">
        {pending.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {pending.map((a) => (
              <div
                key={a.id}
                className="flex items-center gap-2 bg-muted rounded-md px-2 py-1 text-xs"
              >
                <FileText size={12} className="opacity-70" />
                <span className="truncate max-w-[180px]">{a.name}</span>
                <span className="text-muted-foreground">{formatSize(a.size)}</span>
                <button
                  onClick={() => setPending((p) => p.filter((x) => x.id !== a.id))}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2">
          <input
            ref={fileRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0"
            onClick={() => fileRef.current?.click()}
            title="Прикрепить файл"
          >
            <Paperclip size={16} />
          </Button>
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Введите сообщение… (Shift+Enter — новая строка)"
            className="min-h-[40px] max-h-[140px] resize-none text-sm"
            rows={1}
          />
          <Button
            type="button"
            size="icon"
            className="h-9 w-9 shrink-0"
            onClick={handleSend}
            disabled={!text.trim() && pending.length === 0}
          >
            <Send size={16} />
          </Button>
        </div>
      </div>
    </div>
  );
}
