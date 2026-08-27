import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Loader2 } from 'lucide-react';
import { tasksApi } from '@/services/api-extended';
import { toast } from 'sonner';

interface HelpRequestModalProps {
  open: boolean;
  onClose: () => void;
  employeeName: string;
  employeeRole: string;
  projectId: string;
  projectStage?: string;
}

export function HelpRequestModal({ open, onClose, employeeName, employeeRole, projectId, projectStage }: HelpRequestModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    if (!title.trim()) {
      toast.error('Укажите заголовок');
      return;
    }
    setSaving(true);
    try {
      await tasksApi.create({
        project_id: projectId,
        title: title.trim(),
        description: description.trim() || undefined,
        assignee_role: employeeRole,
        stage: projectStage || 'incoming',
        status: 'todo',
        priority: 'medium',
        is_manual: true,
        deadline: deadline || undefined,
      });
      toast.success(`Запрос отправлен: ${employeeName}`);
      setTitle('');
      setDescription('');
      setDeadline('');
      onClose();
    } catch (e) {
      console.warn('[HelpRequestModal] Failed to create task', e);
      toast.error('Ошибка при создании запроса');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Запросить помощь — {employeeName}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Заголовок</Label>
            <Input
              placeholder="С чем нужна помощь?"
              value={title}
              onChange={e => setTitle(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Описание</Label>
            <Textarea
              placeholder="Подробнее опишите задачу…"
              value={description}
              onChange={e => setDescription(e.target.value)}
              rows={3}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Срок</Label>
            <Input
              type="date"
              value={deadline}
              onChange={e => setDeadline(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={saving}>Отмена</Button>
          <Button onClick={handleSubmit} disabled={saving}>
            {saving && <Loader2 size={14} className="animate-spin mr-1" />}
            Отправить
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
