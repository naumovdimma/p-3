import { useMemo, useState } from 'react';
import { X, FileText, UserMinus, UserPlus, Users as UsersIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import {
  CURRENT_USER_ID,
  addParticipant,
  ensureUsersLoaded,
  getUser,
  listUsers,
  listAttachments,
  removeParticipant,
  type Conversation,
} from '@/services/chat-data';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ROLE_LABELS, type UserRole } from '@/contexts/RoleContext';
import { resolveBackendAssetUrl } from '@/services/asset-url';

const roleLabel = (role: string) => ROLE_LABELS[role as UserRole] ?? role;

interface Props {
  conversation: Conversation;
  onClose: () => void;
  onChanged: () => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / 1024 / 1024).toFixed(1)} МБ`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function ChatInfoPanel({ conversation, onClose, onChanged }: Props) {
  const isGroup = conversation.kind === 'group';
  const isOwner = conversation.ownerId === CURRENT_USER_ID;
  const [removing, setRemoving] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [addUserId, setAddUserId] = useState('');

  const attachments = useMemo(
    () => listAttachments(conversation.id),
    [conversation.id, conversation.lastMessage?.id],
  );

  const participants = conversation.participantIds
    .map((id) => getUser(id))
    .filter((u): u is NonNullable<typeof u> => Boolean(u));
  const availableUsers = listUsers().filter((u) => !conversation.participantIds.includes(u.id));

  const openAdd = async () => {
    await ensureUsersLoaded();
    setAdding(true);
  };

  const handleAdd = async () => {
    if (!addUserId) return;
    try {
      await addParticipant(conversation.id, Number(addUserId));
      setAddUserId('');
      setAdding(false);
      onChanged();
    } catch (e) {
      console.error('[chat] add participant failed', e);
    }
  };

  const handleRemove = async (userId: number) => {
    try {
      await removeParticipant(conversation.id, userId);
      setRemoving(null);
      onChanged();
    } catch (e) {
      console.error('[chat] remove participant failed', e);
    }
  };

  const removingUser = removing !== null ? getUser(removing) : null;

  return (
    <aside className="w-full md:w-80 border-l border-border bg-card flex flex-col h-full shrink-0">
      <div className="h-14 px-4 border-b border-border flex items-center justify-between shrink-0">
        <div className="text-sm font-semibold">Информация</div>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose}>
          <X size={16} />
        </Button>
      </div>

      <Tabs defaultValue={isGroup ? 'members' : 'files'} className="flex-1 flex flex-col min-h-0">
        <TabsList className={cn('grid w-full rounded-none border-b border-border bg-transparent', isGroup ? 'grid-cols-2' : 'grid-cols-1')}>
          {isGroup && <TabsTrigger value="members">Участники</TabsTrigger>}
          <TabsTrigger value="files">Вложения</TabsTrigger>
        </TabsList>

        {isGroup && (
          <TabsContent value="members" className="flex-1 overflow-y-auto p-3 mt-0 space-y-1">
            <div className="text-xs text-muted-foreground px-1 pb-2 flex items-center gap-1.5">
              <UsersIcon size={12} />
              {participants.length} участников
            </div>
            {isOwner && (
              adding ? (
                <div className="flex items-center gap-2 px-1 pb-2">
                  <select
                    value={addUserId}
                    onChange={(e) => setAddUserId(e.target.value)}
                    className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs"
                    aria-label="Новый участник"
                  >
                    <option value="">Выберите сотрудника</option>
                    {availableUsers.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                  <Button size="sm" className="h-8" onClick={handleAdd} disabled={!addUserId}>Добавить</Button>
                  <Button size="sm" variant="ghost" className="h-8" onClick={() => setAdding(false)}>Отмена</Button>
                </div>
              ) : (
                <Button variant="outline" size="sm" className="mb-2 w-full" onClick={openAdd}>
                  <UserPlus size={14} /> Добавить участника
                </Button>
              )
            )}
            {participants.map((u) => {
              const isMe = u.id === CURRENT_USER_ID;
              return (
                <div
                  key={u.id}
                  className="flex items-center gap-3 px-2 py-2 rounded-md hover:bg-accent group"
                >
                  <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-xs font-medium shrink-0">
                    {u.name.slice(0, 1)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">
                      {u.name}
                      {isMe && <span className="text-muted-foreground font-normal"> (вы)</span>}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">{roleLabel(u.role)}</div>
                  </div>
                  {isOwner && !isMe && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive"
                      onClick={() => setRemoving(u.id)}
                      title="Удалить из группы"
                    >
                      <UserMinus size={14} />
                    </Button>
                  )}
                </div>
              );
            })}
          </TabsContent>
        )}

        <TabsContent value="files" className="flex-1 overflow-y-auto p-3 mt-0 space-y-1">
          {attachments.length === 0 ? (
            <div className="text-center text-sm text-muted-foreground py-10">Вложений нет</div>
          ) : (
            attachments.map((a) => {
              const author = getUser(a.authorId);
              return (
                <a
                  key={`${a.messageId}-${a.id}`}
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
                  className="flex items-center gap-3 px-2 py-2 rounded-md hover:bg-accent"
                >
                  <div className="w-8 h-8 rounded-md bg-muted flex items-center justify-center shrink-0">
                    <FileText size={14} className="opacity-70" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{a.name}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {formatSize(a.size)} · {author?.name || 'Участник'} · {formatDate(a.createdAt)}
                    </div>
                  </div>
                </a>
              );
            })
          )}
        </TabsContent>
      </Tabs>

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить участника?</AlertDialogTitle>
            <AlertDialogDescription>
              {removingUser?.name} больше не сможет читать и отправлять сообщения в этой группе.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => removing && handleRemove(removing)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Удалить
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  );
}
