import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { GripVertical, Plus, Pencil, Trash2, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { MONTHLY_COLUMNS } from '@/types/monthly-project';
import type { MonthlyServiceStatus } from '@/types/monthly-project';
import type { TaskPriority, TaskCompletionType } from '@/types/project-tasks';
import {
  taskPatternsApi, isBuiltinPattern, type TaskPattern,
  toMonthlyPatternStage, fromMonthlyPatternStage,
} from '@/services/task-patterns';
import { useTaskPatternReorder } from '@/hooks/useTaskPatternReorder';

const STAGES = MONTHLY_COLUMNS.map(c => c.key) as MonthlyServiceStatus[];
const STAGE_LABELS: Record<string, string> = Object.fromEntries(
  MONTHLY_COLUMNS.map(c => [c.key, c.title]),
);

const ASSIGNEE_ROLES = [
  'Менеджер', 'Гл. менеджер', 'Нач. админ. отдела', 'Нач. тех. отдела',
  'Инженер', 'Пом. бухгалтера', 'Бухгалтер', 'Гл. бухгалтер', 'AI',
];

const PRIORITIES: TaskPriority[] = ['high', 'medium', 'low'];
const PRIORITY_LABELS: Record<TaskPriority, string> = {
  high: 'Высокий', medium: 'Средний', low: 'Низкий',
};

interface FormState {
  stage: MonthlyServiceStatus;
  title: string;
  description: string;
  assignee_role: string;
  priority: TaskPriority;
  completion_type: TaskCompletionType;
  days_offset: string;
  blocking: boolean;
  is_active: boolean;
  sort_order: string;
}

const emptyForm = (): FormState => ({
  stage: 'cp',
  title: '',
  description: '',
  assignee_role: 'Менеджер',
  priority: 'medium',
  completion_type: 'manual',
  days_offset: '',
  blocking: false,
  is_active: true,
  sort_order: '0',
});

export function MonthlyTaskPatternsSection() {
  const [patterns, setPatterns] = useState<TaskPattern[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeStage, setActiveStage] = useState<MonthlyServiceStatus | 'all'>('all');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TaskPattern | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());

  const load = async () => {
    setLoading(true);
    try {
      await taskPatternsApi.loadAll();
      setPatterns(taskPatternsApi.getMonthlyPatterns());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = activeStage === 'all'
    ? patterns
    : patterns.filter(p => fromMonthlyPatternStage(p.stage) === activeStage);

  const {
    draggingId,
    dragOverId,
    reordering,
    isStageSelected,
    clearDragState,
    handleDragStart,
    handleDragOver,
    handleDrop,
  } = useTaskPatternReorder({
    patterns,
    setPatterns,
    activeStage,
    stageMatches: (pattern, stage) => fromMonthlyPatternStage(pattern.stage) === stage,
    getPatterns: () => taskPatternsApi.getMonthlyPatterns(),
  });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setOpen(true);
  };

  const openEdit = (p: TaskPattern) => {
    setEditing(p);
    setForm({
      stage: fromMonthlyPatternStage(p.stage) as MonthlyServiceStatus,
      title: p.title,
      description: p.description || '',
      assignee_role: p.assignee_role,
      priority: p.priority,
      completion_type: p.completion_type,
      days_offset: p.days_offset != null ? String(p.days_offset) : '',
      blocking: !!p.blocking,
      is_active: !!p.is_active,
      sort_order: String(p.sort_order ?? 0),
    });
    setOpen(true);
  };

  const save = async () => {
    if (!form.title.trim()) {
      toast.error('Введите название задачи');
      return;
    }
    const payload = {
      stage: toMonthlyPatternStage(form.stage),
      title: form.title.trim(),
      description: form.description.trim() || null,
      assignee_role: form.assignee_role,
      priority: form.priority,
      completion_type: form.completion_type,
      days_offset: form.days_offset ? Number(form.days_offset) : null,
      blocking: form.blocking,
      is_active: form.is_active,
      sort_order: Number(form.sort_order) || 0,
      condition_field: null,
      condition_value: null,
    };
    try {
      if (editing) {
        await taskPatternsApi.update(editing.id, payload);
        toast.success('Паттерн обновлён');
      } else {
        await taskPatternsApi.create(payload);
        toast.success('Паттерн создан');
      }
      setOpen(false);
      load();
    } catch {
      toast.error('Ошибка сохранения');
    }
  };

  const remove = async (p: TaskPattern) => {
    const builtin = isBuiltinPattern(p);
    const question = builtin
      ? `Сбросить настройки задачи «${p.title}» к значениям по умолчанию?`
      : `Удалить паттерн «${p.title}»?`;
    if (!confirm(question)) return;
    try {
      await taskPatternsApi.remove(p.id);
      toast.success(builtin ? 'Настройки сброшены' : 'Паттерн удалён');
      load();
    } catch {
      toast.error('Ошибка');
    }
  };

  const toggleActive = async (p: TaskPattern) => {
    await taskPatternsApi.update(p.id, { is_active: !p.is_active });
    load();
  };

  return (
    <div>
      <div className="flex items-start justify-between mb-4 gap-4">
        <div>
          <h2 className="typo-h2">Паттерны задач ежемесячных услуг</h2>
          <p className="typo-descriptor mt-0.5">
            Все задачи этапов договора ТО, включая зашитые в процессе. Можно переименовать,
            сменить исполнителя, приоритет, дедлайн или отключить
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus size={15} className="mr-1" /> Новый паттерн
        </Button>
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5">
        <button
          onClick={() => setActiveStage('all')}
          className={`px-3 py-1.5 rounded-md text-[13px] border transition-colors ${
            activeStage === 'all'
              ? 'bg-primary/10 border-primary/40 text-primary'
              : 'border-border text-muted-foreground hover:bg-accent'
          }`}
        >
          Все этапы
        </button>
        {STAGES.map(s => (
          <button
            key={s}
            onClick={() => setActiveStage(s)}
            className={`px-3 py-1.5 rounded-md text-[13px] border transition-colors ${
              activeStage === s
                ? 'bg-primary/10 border-primary/40 text-primary'
                : 'border-border text-muted-foreground hover:bg-accent'
            }`}
          >
            {STAGE_LABELS[s]}
          </button>
        ))}
      </div>

      <p className="typo-descriptor mb-3 text-muted-foreground">
        {isStageSelected
          ? 'Перетаскивайте пользовательские паттерны внутри выбранного этапа. Системные задачи закреплены в порядке процесса.'
          : 'Чтобы изменить порядок, выберите конкретный этап. При просмотре всех этапов перетаскивание отключено.'}
      </p>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-24">№</TableHead>
            <TableHead>Этап</TableHead>
            <TableHead>Задача</TableHead>
            <TableHead>Исполнитель</TableHead>
            <TableHead>Приоритет</TableHead>
            <TableHead>Дедлайн</TableHead>
            <TableHead>Активна</TableHead>
            <TableHead className="w-20"></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.map((p, idx) => (
            <TableRow
              key={p.id}
              className={`${!p.is_active ? 'opacity-50' : ''} ${dragOverId === p.id ? 'bg-primary/10' : ''}`}
              onDragOver={(event) => handleDragOver(event, p)}
              onDrop={(event) => handleDrop(event, p)}
            >
              <TableCell className="text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  {isStageSelected && !isBuiltinPattern(p) ? (
                    <button
                      type="button"
                      draggable={!reordering}
                      aria-label={`Перетащить паттерн «${p.title}»`}
                      title="Перетащить паттерн внутри выбранного этапа"
                      className="cursor-grab rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground active:cursor-grabbing disabled:cursor-not-allowed"
                      onDragStart={(event) => handleDragStart(event, p)}
                      onDragEnd={clearDragState}
                      disabled={reordering}
                    >
                      <GripVertical size={15} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      aria-label={isStageSelected
                        ? 'Системная задача: порядок закреплён'
                        : 'Выберите конкретный этап для изменения порядка'}
                      title={isStageSelected
                        ? 'Системная задача: порядок закреплён'
                        : 'Выберите конкретный этап, чтобы изменить порядок'}
                      className="cursor-not-allowed rounded p-1 text-muted-foreground/40"
                    >
                      <GripVertical size={15} />
                    </button>
                  )}
                  <span>{idx + 1}</span>
                </div>
              </TableCell>
              <TableCell>
                <Badge variant="secondary" className="font-normal">
                  {STAGE_LABELS[fromMonthlyPatternStage(p.stage)] || p.stage}
                </Badge>
              </TableCell>
              <TableCell className="font-medium max-w-md">
                <div className="flex items-center gap-2">
                  <span>{p.title}</span>
                  {isBuiltinPattern(p) && (
                    <Badge variant="outline" className="font-normal text-muted-foreground shrink-0">
                      Из процесса
                    </Badge>
                  )}
                </div>
              </TableCell>
              <TableCell>
                <Badge variant="outline">{p.assignee_role}</Badge>
              </TableCell>
              <TableCell className="text-muted-foreground">{PRIORITY_LABELS[p.priority]}</TableCell>
              <TableCell className="text-muted-foreground">
                {p.days_offset != null ? `+${p.days_offset} дн.` : '—'}
              </TableCell>
              <TableCell>
                <Switch checked={p.is_active} onCheckedChange={() => toggleActive(p)} />
              </TableCell>
              <TableCell>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(p)}>
                    <Pencil size={13} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => remove(p)}
                    title={isBuiltinPattern(p) ? 'Сбросить к значениям по умолчанию' : 'Удалить'}
                  >
                    {isBuiltinPattern(p)
                      ? <RotateCcw size={13} className="text-muted-foreground" />
                      : <Trash2 size={13} className="text-destructive" />}
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {filtered.length === 0 && !loading && (
        <p className="typo-descriptor text-center py-8">
          Нет паттернов{activeStage !== 'all' ? ' для выбранного этапа' : ''}
        </p>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>
              {editing
                ? (isBuiltinPattern(editing) ? 'Настройка задачи процесса' : 'Редактировать паттерн')
                : 'Новый паттерн задачи'}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div>
              <Label className="mb-1.5 block">Этап *</Label>
              <Select
                value={form.stage}
                onValueChange={v => setForm({ ...form, stage: v as MonthlyServiceStatus })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STAGES.map(s => <SelectItem key={s} value={s}>{STAGE_LABELS[s]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="mb-1.5 block">Название задачи *</Label>
              <Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
            </div>

            <div>
              <Label className="mb-1.5 block">Описание</Label>
              <Textarea
                rows={2}
                value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1.5 block">Исполнитель *</Label>
                <Select value={form.assignee_role} onValueChange={v => setForm({ ...form, assignee_role: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ASSIGNEE_ROLES.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="mb-1.5 block">Приоритет</Label>
                <Select value={form.priority} onValueChange={v => setForm({ ...form, priority: v as TaskPriority })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map(p => <SelectItem key={p} value={p}>{PRIORITY_LABELS[p]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1.5 block">Тип завершения</Label>
                <Select
                  disabled={!!editing && isBuiltinPattern(editing)}
                  value={form.completion_type}
                  onValueChange={v => setForm({ ...form, completion_type: v as TaskCompletionType })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manual">Вручную</SelectItem>
                    <SelectItem value="auto">Автоматически</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="mb-1.5 block">Дедлайн (дней от старта этапа)</Label>
                <Input
                  type="number"
                  value={form.days_offset}
                  onChange={e => setForm({ ...form, days_offset: e.target.value })}
                  placeholder="например 3"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1.5 block">Порядок</Label>
                <Input
                  type="number"
                  value={form.sort_order}
                  onChange={e => setForm({ ...form, sort_order: e.target.value })}
                />
              </div>
              <div className="flex items-end gap-4 pb-1">
                <div className="flex items-center gap-2">
                  <Switch
                    checked={form.blocking}
                    onCheckedChange={v => setForm({ ...form, blocking: v })}
                  />
                  <Label className="cursor-pointer">Блокирующая</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={form.is_active}
                    onCheckedChange={v => setForm({ ...form, is_active: v })}
                  />
                  <Label className="cursor-pointer">Активна</Label>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Отмена</Button>
            <Button onClick={save}>{editing ? 'Сохранить' : 'Создать'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
