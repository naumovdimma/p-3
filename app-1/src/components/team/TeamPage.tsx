import { useState, useEffect, useMemo } from 'react';
import { Employee, EmployeeRole } from '@/types/project';
import { employeesApi } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Search, Settings, ArrowUpDown, Filter } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const roleLabels: Record<EmployeeRole, string> = {
  head_manager: 'Главный менеджер',
  object_manager: 'Менеджер объекта',
  engineer: 'Инженер',
  designer: 'Проектировщик',
  supply: 'Снабжение',
  accountant: 'Бухгалтер',
  tender_specialist: 'Тендерный специалист',
  commissioning_engineer: 'Инженер ПНР',
  service_engineer: 'Сервисная служба',
  installation_team: 'Монтажная бригада',
};

const roleColors: Record<EmployeeRole, string> = {
  head_manager: 'bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))]',
  object_manager: 'bg-[hsl(var(--status-warning-bg))] text-[hsl(var(--status-warning))]',
  engineer: 'bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success))]',
  designer: 'bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))]',
  supply: 'bg-[hsl(var(--status-error-bg))] text-[hsl(var(--status-error))]',
  accountant: 'bg-[hsl(var(--status-warning-bg))] text-[hsl(var(--status-warning))]',
  tender_specialist: 'bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))]',
  commissioning_engineer: 'bg-[hsl(var(--status-warning-bg))] text-[hsl(var(--status-warning))]',
  service_engineer: 'bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))]',
  installation_team: 'bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success))]',
};

type SortField = 'name' | 'role' | 'position' | 'email';
type SortDir = 'asc' | 'desc';

export function TeamPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<EmployeeRole | 'all'>('all');
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  useEffect(() => {
    employeesApi.getAll().then(setEmployees);
  }, []);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const filtered = useMemo(() => {
    let list = employees;
    if (roleFilter !== 'all') list = list.filter(e => e.role === roleFilter);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(e =>
        e.name.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.phone.includes(q)
      );
    }
    list = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'name') cmp = a.name.localeCompare(b.name);
      if (sortField === 'role') cmp = roleLabels[a.role].localeCompare(roleLabels[b.role]);
      if (sortField === 'position') cmp = (a.position || '').localeCompare(b.position || '');
      if (sortField === 'email') cmp = a.email.localeCompare(b.email);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [employees, search, roleFilter, sortField, sortDir]);

  const SortButton = ({ field, children }: { field: SortField; children: React.ReactNode }) => (
    <button
      onClick={() => toggleSort(field)}
      className="flex items-center gap-1 hover:text-foreground transition-colors"
    >
      {children}
      <ArrowUpDown size={14} className={cn('opacity-30', sortField === field && 'opacity-100 text-primary')} />
    </button>
  );

  return (
    <div className="p-6 h-full overflow-auto scrollbar-thin">
      {/* Toolbar */}
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Поиск по имени, email или телефону…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-9 h-9"
          />
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5">
              <Filter size={14} />
              {roleFilter === 'all' ? 'Все роли' : roleLabels[roleFilter]}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onClick={() => setRoleFilter('all')}>Все роли</DropdownMenuItem>
            {(Object.keys(roleLabels) as EmployeeRole[]).map(role => (
              <DropdownMenuItem key={role} onClick={() => setRoleFilter(role)}>
                {roleLabels[role]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <span className="typo-descriptor ml-auto">{filtered.length} из {employees.length}</span>
      </div>

      {/* Table */}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[60px]">Аватар</TableHead>
            <TableHead><SortButton field="name">ФИО</SortButton></TableHead>
            <TableHead><SortButton field="role">Роль</SortButton></TableHead>
            <TableHead><SortButton field="position">Должность</SortButton></TableHead>
            <TableHead><SortButton field="email">Почта</SortButton></TableHead>
            <TableHead>Телефон</TableHead>
            <TableHead className="text-right w-[80px]">Действия</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.map(emp => (
            <TableRow key={emp.id} className="hover:bg-accent/50">
              <TableCell>
                <div className="w-9 h-9 rounded-full bg-accent flex items-center justify-center font-medium text-accent-foreground shrink-0" style={{ fontSize: '14px' }}>
                  {emp.name.split(' ').map(n => n[0]).join('')}
                </div>
              </TableCell>
              <TableCell className="font-medium">{emp.name}</TableCell>
              <TableCell>
                <Badge className={cn('font-normal', roleColors[emp.role])}>
                  {roleLabels[emp.role]}
                </Badge>
              </TableCell>
              <TableCell className="font-medium">{emp.position || '—'}</TableCell>
              <TableCell className="typo-descriptor">{emp.email}</TableCell>
              <TableCell className="typo-descriptor">{emp.phone}</TableCell>
              <TableCell className="text-right">
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <Settings size={16} />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {filtered.length === 0 && (
        <p className="typo-descriptor text-center py-12">Нет сотрудников по заданным критериям</p>
      )}
    </div>
  );
}
