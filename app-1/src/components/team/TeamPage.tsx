import { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, Filter, Pencil, Plus, Search, UserX } from 'lucide-react';
import { toast } from 'sonner';
import type { Employee, EmployeeRole } from '@/types/project';
import { employeesApi, type EmployeeDraft } from '@/services/api';
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type UserRole } from '@/contexts/RoleContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

const ROLE_CODES = Object.keys(ROLE_LABELS) as EmployeeRole[];

const roleLabel = (role: string) => ROLE_LABELS[role as UserRole] ?? role;

type SortField = 'name' | 'role';
type SortDir = 'asc' | 'desc';

interface EditorState {
  employee?: Employee;
  draft: EmployeeDraft;
}

const emptyDraft = (): EmployeeDraft => ({
  name: '',
  role: 'engineer',
  email: '',
  phone: '',
  job_functions: [],
  is_active: true,
});

export function TeamPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | EmployeeRole>('all');
  const [showInactive, setShowInactive] = useState(false);
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [editor, setEditor] = useState<EditorState | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setEmployees(await employeesApi.getAll());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortDir(dir => (dir === 'asc' ? 'desc' : 'asc'));
    else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const filtered = useMemo(() => {
    let list = employees;
    if (!showInactive) list = list.filter(employee => employee.is_active !== false);
    if (roleFilter !== 'all') list = list.filter(employee => employee.role === roleFilter);
    if (search) {
      const query = search.toLowerCase();
      list = list.filter(employee =>
        employee.name.toLowerCase().includes(query) ||
        employee.email.toLowerCase().includes(query) ||
        employee.phone.includes(query) ||
        (employee.job_functions ?? []).some(fn => roleLabel(fn).toLowerCase().includes(query)));
    }
    return [...list].sort((a, b) => {
      const cmp = sortField === 'name'
        ? a.name.localeCompare(b.name)
        : roleLabel(a.role).localeCompare(roleLabel(b.role));
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [employees, search, roleFilter, showInactive, sortField, sortDir]);

  const inactiveCount = employees.filter(employee => employee.is_active === false).length;

  const handleSaved = (saved: Employee) => {
    setEmployees(current => {
      const exists = current.some(employee => employee.id === saved.id);
      return exists
        ? current.map(employee => (employee.id === saved.id ? saved : employee))
        : [saved, ...current];
    });
  };

  const SortButton = ({ field, children }: { field: SortField; children: React.ReactNode }) => (
    <button onClick={() => toggleSort(field)} className="flex items-center gap-1 transition-colors hover:text-foreground">
      {children}
      <ArrowUpDown size={14} className={cn('opacity-30', sortField === field && 'text-primary opacity-100')} />
    </button>
  );

  return (
    <div className="h-full overflow-auto p-6 scrollbar-thin">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[200px] max-w-md flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Поиск по имени, email, телефону или функции…"
            value={search}
            onChange={event => setSearch(event.target.value)}
            className="h-9 pl-9"
          />
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5">
              <Filter size={14} />
              {roleFilter === 'all' ? 'Все роли' : roleLabel(roleFilter)}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-[320px] overflow-y-auto">
            <DropdownMenuItem onClick={() => setRoleFilter('all')}>Все роли</DropdownMenuItem>
            {ROLE_CODES.map(role => (
              <DropdownMenuItem key={role} onClick={() => setRoleFilter(role)}>
                {roleLabel(role)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <label className="flex items-center gap-2 typo-descriptor text-muted-foreground">
          <Switch checked={showInactive} onCheckedChange={setShowInactive} />
          Неактивные{inactiveCount > 0 ? ` (${inactiveCount})` : ''}
        </label>

        <span className="typo-descriptor ml-auto">{filtered.length} из {employees.length}</span>

        <Button size="sm" className="h-9 gap-1.5" onClick={() => setEditor({ draft: emptyDraft() })}>
          <Plus size={16} /> Сотрудник
        </Button>
      </div>

      <p className="mb-3 typo-descriptor text-muted-foreground">
        Роль доступа определяет права в CRM. Рабочие функции показывают, кем сотрудник выступает в проектах и задачах;
        их может быть несколько. Уволенные сотрудники деактивируются, история сохраняется.
      </p>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="min-w-[220px]"><SortButton field="name">ФИО</SortButton></TableHead>
            <TableHead><SortButton field="role">Роль доступа</SortButton></TableHead>
            <TableHead>Рабочие функции</TableHead>
            <TableHead>Почта</TableHead>
            <TableHead>Телефон</TableHead>
            <TableHead className="w-[110px]">Статус</TableHead>
            <TableHead className="w-[60px] text-right">Изменить</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.map(employee => {
            const functions = employee.job_functions ?? [];
            const inactive = employee.is_active === false;
            return (
              <TableRow key={employee.id} className={cn('hover:bg-accent/50', inactive && 'opacity-60')}>
                <TableCell>
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-medium text-accent-foreground">
                      {employee.name.split(' ').filter(Boolean).map(part => part[0]).slice(0, 2).join('')}
                    </div>
                    <span className="font-medium">{employee.name}</span>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge className="bg-muted font-normal text-foreground">{roleLabel(employee.role)}</Badge>
                </TableCell>
                <TableCell>
                  {functions.length > 0 ? (
                    <div className="flex max-w-[260px] flex-wrap gap-1">
                      {functions.slice(0, 3).map(fn => (
                        <Badge key={fn} variant="outline" className="font-normal">{roleLabel(fn)}</Badge>
                      ))}
                      {functions.length > 3 && (
                        <Badge variant="outline" className="font-normal" title={functions.map(roleLabel).join(', ')}>
                          +{functions.length - 3}
                        </Badge>
                      )}
                    </div>
                  ) : (
                    <span className="typo-descriptor text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="typo-descriptor">{employee.email || '—'}</TableCell>
                <TableCell className="typo-descriptor">{employee.phone || '—'}</TableCell>
                <TableCell>
                  {inactive ? (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <UserX size={12} /> Неактивен
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs text-[hsl(var(--status-success))]">
                      <span className="h-1.5 w-1.5 rounded-full bg-current" /> Активен
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    title="Редактировать сотрудника"
                    onClick={() => setEditor({
                      employee,
                      draft: {
                        name: employee.name,
                        role: employee.role,
                        email: employee.email,
                        phone: employee.phone,
                        job_functions: [...(employee.job_functions ?? [])],
                        is_active: employee.is_active !== false,
                      },
                    })}
                  >
                    <Pencil size={15} />
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      {!loading && filtered.length === 0 && (
        <p className="py-12 text-center typo-descriptor">Нет сотрудников по заданным критериям</p>
      )}
      {loading && <p className="py-12 text-center typo-descriptor">Загрузка сотрудников…</p>}

      <EmployeeDialog
        state={editor}
        onClose={() => setEditor(null)}
        onSaved={(saved) => { handleSaved(saved); setEditor(null); }}
      />
    </div>
  );
}

function EmployeeDialog({
  state, onClose, onSaved,
}: {
  state: EditorState | null;
  onClose: () => void;
  onSaved: (employee: Employee) => void;
}) {
  const [draft, setDraft] = useState<EmployeeDraft>(emptyDraft());
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (state) setDraft(state.draft); }, [state]);

  if (!state) return null;
  const isNew = !state.employee;

  const toggleFunction = (role: EmployeeRole) => {
    setDraft(current => {
      const functions = current.job_functions ?? [];
      return {
        ...current,
        job_functions: functions.includes(role)
          ? functions.filter(item => item !== role)
          : [...functions, role],
      };
    });
  };

  const save = async () => {
    if (!draft.name.trim()) { toast.error('Укажите ФИО сотрудника'); return; }
    setSaving(true);
    try {
      const saved = state.employee
        ? await employeesApi.update(state.employee.id, draft)
        : await employeesApi.create(draft);
      toast.success(isNew ? 'Сотрудник добавлен' : 'Карточка сотрудника обновлена');
      onSaved(saved);
    } catch (error) {
      console.error('[TeamPage] employee save failed', error);
      toast.error('Не удалось сохранить сотрудника');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!state} onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="typo-h2">{isNew ? 'Новый сотрудник' : 'Карточка сотрудника'}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className="typo-text font-medium">ФИО *</Label>
            <Input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="typo-text font-medium">Почта</Label>
              <Input type="email" value={draft.email ?? ''} onChange={event => setDraft({ ...draft, email: event.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label className="typo-text font-medium">Телефон</Label>
              <Input value={draft.phone ?? ''} onChange={event => setDraft({ ...draft, phone: event.target.value })} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="typo-text font-medium">Основная роль доступа</Label>
            <Select
              value={draft.role}
              onValueChange={value => setDraft({ ...draft, role: value as EmployeeRole })}
            >
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-[320px]">
                {ROLE_CODES.map(role => (
                  <SelectItem key={role} value={role}>{roleLabel(role)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="typo-descriptor text-muted-foreground">{ROLE_DESCRIPTIONS[draft.role as UserRole]}</p>
          </div>

          <div className="space-y-2">
            <Label className="typo-text font-medium">Рабочие функции</Label>
            <p className="typo-descriptor text-muted-foreground">
              Отметьте все функции, которые сотрудник выполняет. На права доступа это не влияет —
              они определяются основной ролью.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ROLE_CODES.map(role => {
                const active = (draft.job_functions ?? []).includes(role);
                return (
                  <button
                    key={role}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleFunction(role)}
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-xs transition-colors',
                      active
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {roleLabel(role)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <p className="text-sm font-medium">Сотрудник активен</p>
              <p className="typo-descriptor text-muted-foreground">
                Выключите для уволенных: карточка и история сохранятся, но сотрудник скроется из списка.
              </p>
            </div>
            <Switch
              checked={draft.is_active !== false}
              onCheckedChange={checked => setDraft({ ...draft, is_active: checked })}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Отмена</Button>
          <Button onClick={save} disabled={saving}>{saving ? 'Сохранение…' : 'Сохранить'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
