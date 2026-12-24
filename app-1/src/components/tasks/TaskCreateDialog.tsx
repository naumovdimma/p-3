import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { CalendarIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { employeesApi } from '@/services/api';
import type { Employee } from '@/types/project';
import { useAuth } from '@/contexts/AuthContext';
import {
  MONTHLY_ASSIGNEE_ROLES,
  ASSIGNEE_ROLE_TO_EMPLOYEE_ROLES,
  MONTHLY_PRIORITY_LABEL,
  type MonthlyTaskPriority,
  monthlyManualTasksApi,
  type ContractTaskAssignee,
} from '@/services/monthly-manual-tasks';

export type TaskPriorityValue = MonthlyTaskPriority;

export interface TaskCreatePayload {
  title: string;
  description?: string;
  assignee_role: string;
  assignee_name?: string;
  assignee_employee_id?: number;
  priority: TaskPriorityValue;
  deadline?: string | null;
  stage: string;
  created_by?: string;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Заголовок контекста — название проекта или договора */
  contextTitle: string;
  /** Опции этапа. Если не передать — поле этапа скрывается */
  stageOptions?: { value: string; label: string }[];
  defaultStage: string;
  fromContract?: boolean;
  onSubmit: (payload: TaskCreatePayload) => Promise<void> | void;
}

export const TASK_ASSIGNEE_ROLES = MONTHLY_ASSIGNEE_ROLES;

export function TaskCreateDialog({
  open,
  onOpenChange,
  contextTitle,
  stageOptions,
  defaultStage,
  fromContract = false,
  onSubmit,
}: Props) {
  const { user } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assigneeRole, setAssigneeRole] = useState('');
  const [assigneeName, setAssigneeName] = useState('');
  const [contractAssignees, setContractAssignees] = useState<ContractTaskAssignee[]>([]);
  const [contractAssigneeId, setContractAssigneeId] = useState('');
  const [assigneeLoadState, setAssigneeLoadState] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [priority, setPriority] = useState<TaskPriorityValue>('medium');
  const [deadline, setDeadline] = useState<Date | undefined>(undefined);
  const [stage, setStage] = useState(defaultStage);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStage(defaultStage);
    if (fromContract) {
      let active = true;
      setContractAssigneeId('');
      setContractAssignees([]);
      setAssigneeLoadState('loading');
      monthlyManualTasksApi.contractAssignees().then(list => {
        if (!active) return;
        setContractAssignees(list);
        setAssigneeLoadState('loaded');
      }).catch(() => { if (active) setAssigneeLoadState('error'); });
      return () => { active = false; };
    }
    employeesApi.getAll()
      .then(list => setEmployees(list.filter(e => e.is_active !== false)))
      .catch(() => setEmployees([]));
  }, [open, defaultStage, fromContract]);

  const people = useMemo(() => {
    const roles = ASSIGNEE_ROLE_TO_EMPLOYEE_ROLES[assigneeRole] ?? [];
    if (roles.length === 0) return employees;
    return employees.filter((e) => roles.includes(e.role as string));
  }, [employees, assigneeRole]);

  const reset = () => {
    setTitle('');
    setDescription('');
    setAssigneeRole('');
    setAssigneeName('');
    setContractAssigneeId('');
    setPriority('medium');
    setDeadline(undefined);
    setStage(defaultStage);
  };

  const submit = async () => {
    const contractAssignee = contractAssignees.find((employee) => String(employee.id) === contractAssigneeId);
    if (!title.trim() || (fromContract ? !contractAssignee || !deadline : !assigneeRole)) {
      toast.error(fromContract ? 'Укажите название, сотрудника и срок' : 'Укажите название и роль исполнителя');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim() || undefined,
        assignee_role: contractAssignee?.assignee_role ?? assigneeRole,
        assignee_name: contractAssignee?.name ?? (assigneeName || undefined),
        assignee_employee_id: contractAssignee?.id,
        priority,
        deadline: deadline ? format(deadline, 'yyyy-MM-dd') : null,
        stage,
        created_by: user?.name || user?.username || '',
      });
      toast.success(
        priority === 'critical' ? 'Критическая задача создана — карточка помечена' : 'Задача создана',
      );
      reset();
      onOpenChange(false);
    } catch (e) {
      console.warn('[TaskCreateDialog] create failed', e);
      const message = e instanceof Error && e.message.includes('Такая активная задача уже существует')
        ? 'Такая задача уже есть. Откройте или используйте существующую задачу.'
        : 'Не удалось создать задачу';
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>Новая задача для «{contextTitle}»</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div>
            <Label className="mb-1.5 block">Название *</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Что нужно сделать" />
          </div>
          <div>
            <Label className="mb-1.5 block">Описание задачи</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Детали, требования, ссылки…"
              rows={3}
            />
          </div>
          {fromContract ? <div>
            <Label htmlFor="contract-assignee" className="mb-1.5 block">Сотрудник *</Label>
            <Select value={contractAssigneeId} onValueChange={setContractAssigneeId} disabled={!contractAssignees.length}>
              <SelectTrigger id="contract-assignee"><SelectValue placeholder="Выберите сотрудника" /></SelectTrigger>
              <SelectContent>
                {contractAssignees.map(employee => (
                  <SelectItem key={employee.id} value={String(employee.id)}>
                    {employee.name} · {employee.assignee_role}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {assigneeLoadState === 'loading' && <p className="mt-1 text-xs text-muted-foreground">Загружаем сотрудников…</p>}
            {assigneeLoadState === 'error' && <p role="alert" className="mt-1 text-xs text-destructive">Не удалось загрузить сотрудников. Откройте форму ещё раз.</p>}
            {assigneeLoadState === 'loaded' && !contractAssignees.length && <p className="mt-1 text-xs text-muted-foreground">Нет сотрудников с доступом к задачам и договорам.</p>}
          </div> : <>
          <div>
            <Label className="mb-1.5 block">Роль / тип исполнителя *</Label>
            <Select
              value={assigneeRole}
              onValueChange={(v) => {
                setAssigneeRole(v);
                setAssigneeName('');
              }}
            >
              <SelectTrigger><SelectValue placeholder="Выберите роль" /></SelectTrigger>
              <SelectContent>
                {TASK_ASSIGNEE_ROLES.map((r) => (
                  <SelectItem key={r} value={r}>{r}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="mb-1.5 block">Сотрудник</Label>
            <Select value={assigneeName} onValueChange={setAssigneeName} disabled={!assigneeRole}>
              <SelectTrigger>
                <SelectValue placeholder={assigneeRole ? 'Выберите сотрудника' : 'Сначала выберите роль'} />
              </SelectTrigger>
              <SelectContent>
                {people.map((e) => (
                  <SelectItem key={e.id} value={e.name}>
                    {e.name}{e.position ? ` · ${e.position}` : ''}
                  </SelectItem>
                ))}
                {people.length === 0 && (
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">Нет сотрудников с этой ролью</div>
                )}
              </SelectContent>
            </Select>
          </div>
          </>}
          {stageOptions && stageOptions.length > 0 && (
            <div>
              <Label className="mb-1.5 block">Этап</Label>
              <Select value={stage} onValueChange={setStage}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {stageOptions.map((s) => (
                    <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div>
            <Label className="mb-1.5 block">Приоритет</Label>
            <Select value={priority} onValueChange={(v) => setPriority(v as TaskPriorityValue)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {(['critical', 'high', 'medium', 'low'] as TaskPriorityValue[]).map((p) => (
                  <SelectItem key={p} value={p}>{MONTHLY_PRIORITY_LABEL[p]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            {fromContract ? <>
              <Label htmlFor="contract-task-deadline" className="mb-1.5 block">Срок *</Label>
              <Input id="contract-task-deadline" type="date" value={deadline ? format(deadline, 'yyyy-MM-dd') : ''}
                onChange={(event) => {
                  const date = event.currentTarget.value;
                  setDeadline(date ? new Date(`${date}T12:00:00`) : undefined);
                }} />
            </> : <>
            <Label className="mb-1.5 block">Дедлайн</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn('w-full justify-start text-left font-normal', !deadline && 'text-muted-foreground')}
                >
                  <CalendarIcon size={14} className="mr-2" />
                  {deadline ? format(deadline, 'd MMMM yyyy', { locale: ru }) : 'Выберите дату'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={deadline}
                  onSelect={setDeadline}
                  initialFocus
                  className={cn('p-3 pointer-events-auto')}
                />
              </PopoverContent>
            </Popover>
            </>}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Отмена</Button>
          <Button onClick={submit} disabled={saving}>Создать</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
