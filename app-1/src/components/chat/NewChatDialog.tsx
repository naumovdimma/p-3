import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { toast } from 'sonner';
import {
  createDirectConversation,
  createGroupConversation,
  ensureUsersLoaded,
  listUsers,
  type ChatUser,
} from '@/services/chat-data';
import { ROLE_LABELS, type UserRole } from '@/contexts/RoleContext';

const roleLabel = (role: string) =>
  ROLE_LABELS[role as UserRole] ?? role;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (conversationId: number) => void;
}

export function NewChatDialog({ open, onOpenChange, onCreated }: Props) {
  const [users, setUsers] = useState<ChatUser[]>(() => listUsers());
  const [tab, setTab] = useState<'direct' | 'group'>('direct');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [groupName, setGroupName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    ensureUsersLoaded().then(() => setUsers(listUsers()));
  }, [open]);

  const reset = () => {
    setSelected(new Set());
    setGroupName('');
    setTab('direct');
  };

  const toggle = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCreate = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      if (tab === 'direct') {
        const userId = Array.from(selected)[0];
        if (!userId) return;
        const conv = await createDirectConversation(userId);
        onCreated(conv.id);
      } else {
        if (selected.size === 0 || !groupName.trim()) return;
        const conv = await createGroupConversation(groupName.trim(), Array.from(selected));
        onCreated(conv.id);
      }
      reset();
      onOpenChange(false);
    } catch (e) {
      console.error('[chat] create conversation failed', e);
      toast.error('Не удалось создать чат');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Новый чат</DialogTitle>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => { setTab(v as 'direct' | 'group'); setSelected(new Set()); }}>
          <TabsList className="grid grid-cols-2 w-full">
            <TabsTrigger value="direct">Личный</TabsTrigger>
            <TabsTrigger value="group">Группа</TabsTrigger>
          </TabsList>

          <TabsContent value="direct" className="mt-4 space-y-2">
            <div className="text-xs text-muted-foreground">Выберите одного сотрудника</div>
            <div className="max-h-72 overflow-y-auto border border-border rounded-md divide-y divide-border">
              {users.length === 0 && (
                <div className="px-3 py-4 text-sm text-muted-foreground text-center">Нет сотрудников</div>
              )}
              {users.map((u) => (
                <label
                  key={u.id}
                  className="flex items-center gap-3 px-3 py-2 hover:bg-accent cursor-pointer"
                >
                  <input
                    type="radio"
                    name="direct-user"
                    checked={selected.has(u.id)}
                    onChange={() => setSelected(new Set([u.id]))}
                    className="accent-primary"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{u.name}</div>
                    <div className="text-xs text-muted-foreground truncate">{roleLabel(u.role)}</div>
                  </div>
                </label>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="group" className="mt-4 space-y-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Название группы</label>
              <Input
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Напр. Координация по объектам"
              />
            </div>
            <div className="text-xs text-muted-foreground">Выберите участников</div>
            <div className="max-h-60 overflow-y-auto border border-border rounded-md divide-y divide-border">
              {users.map((u) => (
                <label
                  key={u.id}
                  className="flex items-center gap-3 px-3 py-2 hover:bg-accent cursor-pointer"
                >
                  <Checkbox checked={selected.has(u.id)} onCheckedChange={() => toggle(u.id)} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{u.name}</div>
                    <div className="text-xs text-muted-foreground truncate">{roleLabel(u.role)}</div>
                  </div>
                </label>
              ))}
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Отмена</Button>
          <Button
            onClick={handleCreate}
            disabled={
              submitting || selected.size === 0 || (tab === 'group' && !groupName.trim())
            }
          >
            {submitting ? 'Создание…' : 'Создать'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
