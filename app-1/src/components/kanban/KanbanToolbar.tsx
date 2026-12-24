import { useState } from 'react';
import { Search, SlidersHorizontal, ArrowUpDown, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Popover, PopoverContent, PopoverTrigger,
} from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import type { Project, ProjectPriority, LeadSource, ObjectStatus, ContractStatus, Employee } from '@/types/project';

// ── Filter types ──

export interface KanbanFilters {
  search: string;
  assigneeIds: string[];
  objectTypes: ObjectStatus[];
  priorities: ProjectPriority[];
  contractForms: ContractStatus[];
  leadSources: LeadSource[];
  paymentStatus: ('paid' | 'unpaid' | 'any')[];
  systems: ('fire' | 'soue' | 'video' | 'access' | 'alarm')[];
  closureStatus: ('follow_up' | 'archive')[];
}

export type SortKey =
  | 'priority'
  | 'installation_date'
  | 'time_in_status'
  | 'last_activity'
  | 'title';

export const emptyFilters: KanbanFilters = {
  search: '',
  assigneeIds: [],
  objectTypes: [],
  priorities: [],
  contractForms: [],
  leadSources: [],
  paymentStatus: [],
  systems: [],
  closureStatus: [],
};

// ── Label maps ──

const priorityLabels: Record<ProjectPriority, string> = {
  low: 'Низкий', medium: 'Средний', high: 'Высокий', critical: 'Критический',
};

const objectTypeLabels: Record<ObjectStatus, string> = {
  construction: 'Стройка', active: 'Действующий',
};

const sourceLabels: Record<LeadSource, string> = {
  email: 'Входящее письмо', phone: 'Входящий звонок',
  whatsapp: 'WhatsApp', telegram: 'Telegram',
  website_form: 'Форма на сайте', agent: 'Агент', auction: 'Аукцион',
};

const contractLabels: Record<ContractStatus, string> = {
  ours: 'Наша форма', client: 'Форма заказчика', none: 'Не выбран',
};

const systemLabels: Record<KanbanFilters['systems'][number], string> = {
  fire: 'АПС', soue: 'СОУЭ', video: 'Видеонаблюдение',
  access: 'СКУД', alarm: 'ОС',
};

const sortLabels: Record<SortKey, string> = {
  priority: 'По приоритету',
  installation_date: 'По дате монтажа/ТО',
  time_in_status: 'По времени в статусе',
  last_activity: 'По последней активности',
  title: 'По названию',
};

// ── Filter logic ──

export function applyFilters(projects: Project[], filters: KanbanFilters): Project[] {
  return projects.filter(p => {
    // Search
    if (filters.search) {
      const q = filters.search.toLowerCase();
      const searchable = [p.title, p.client_name, p.address, p.notes].join(' ').toLowerCase();
      if (!searchable.includes(q)) return false;
    }

    // Assignee
    if (filters.assigneeIds.length > 0) {
      const ids = Object.values(p.assignees).filter(Boolean).map((e) => (e as Employee).id);
      if (!filters.assigneeIds.some(id => ids.includes(id))) return false;
    }

    // Object type (now object_status)
    if (filters.objectTypes.length > 0 && p.sales.questionnaire_data) {
      if (!filters.objectTypes.includes(p.sales.questionnaire_data.object_status)) return false;
    }

    // Priority
    if (filters.priorities.length > 0) {
      if (!filters.priorities.includes(p.priority)) return false;
    }

    // Contract form
    if (filters.contractForms.length > 0) {
      if (!filters.contractForms.includes(p.sales.contract_status)) return false;
    }

    // Lead source
    if (filters.leadSources.length > 0) {
      if (!filters.leadSources.includes(p.sales.leads_source)) return false;
    }

    // Payment status
    if (filters.paymentStatus.length > 0 && !filters.paymentStatus.includes('any')) {
      const isPaid = p.sales.advance_paid && (p.column !== 'handover_112' || p.handover.final_payment_received);
      if (filters.paymentStatus.includes('paid') && !isPaid) return false;
      if (filters.paymentStatus.includes('unpaid') && isPaid) return false;
    }

    // Systems (now project_types based)
    if (filters.systems.length > 0 && p.sales.questionnaire_data) {
      const pt = p.sales.questionnaire_data.project_types;
      const has: Record<string, boolean> = {
        fire: pt.some(t => t.includes('sps')), soue: pt.some(t => t.includes('soue')), video: pt.some(t => t.includes('ktso')),
        access: pt.some(t => t.includes('bao')), alarm: pt.some(t => t.includes('rspi')),
      };
      if (!filters.systems.some(s => has[s])) return false;
    }

    if (filters.closureStatus.length > 0) {
      const closure = p.aftercare?.closure;
      if (!closure) return false;
      const status = closure.future_cooperation === 'possible' ? 'follow_up' : 'archive';
      if (!filters.closureStatus.includes(status)) return false;
    }

    return true;
  });
}

export function applySort(projects: Project[], sortKey: SortKey): Project[] {
  const sorted = [...projects];
  sorted.sort((a, b) => {
    switch (sortKey) {
      case 'priority': {
        const order: Record<ProjectPriority, number> = { critical: 0, high: 1, medium: 2, low: 3 };
        return order[a.priority] - order[b.priority];
      }
      case 'installation_date': {
        const da = a.implementation.installation_date || a.maintenance.next_service_date || '9999';
        const db = b.implementation.installation_date || b.maintenance.next_service_date || '9999';
        return da.localeCompare(db);
      }
      case 'time_in_status': {
        return new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime();
      }
      case 'last_activity': {
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
      }
      case 'title':
        return a.title.localeCompare(b.title);
      default:
        return 0;
    }
  });
  return sorted;
}

// ── Active filter count ──

function countActiveFilters(filters: KanbanFilters): number {
  let count = 0;
  if (filters.assigneeIds.length) count++;
  if (filters.objectTypes.length) count++;
  if (filters.priorities.length) count++;
  if (filters.contractForms.length) count++;
  if (filters.leadSources.length) count++;
  if (filters.paymentStatus.length) count++;
  if (filters.systems.length) count++;
  if (filters.closureStatus.length) count++;
  return count;
}

// ── Component ──

interface KanbanToolbarProps {
  filters: KanbanFilters;
  onFiltersChange: (f: KanbanFilters) => void;
  sortKey: SortKey;
  onSortChange: (s: SortKey) => void;
  employees: Employee[];
  totalCount: number;
  filteredCount: number;
  children?: React.ReactNode;
}

function CheckboxGroup<T extends string>({
  items,
  selected,
  onChange,
  labels,
}: {
  items: T[];
  selected: T[];
  onChange: (v: T[]) => void;
  labels: Record<T, string>;
}) {
  return (
    <div className="space-y-1.5">
      {items.map(item => (
        <label key={item} className="flex items-center gap-2 cursor-pointer py-0.5">
          <Checkbox
            checked={selected.includes(item)}
            onCheckedChange={(checked) => {
              onChange(checked ? [...selected, item] : selected.filter(v => v !== item));
            }}
          />
          <span className="typo-text">{labels[item]}</span>
        </label>
      ))}
    </div>
  );
}

export function KanbanToolbar({
  filters, onFiltersChange, sortKey, onSortChange,
  employees, totalCount, filteredCount, children,
}: KanbanToolbarProps) {
  const [filterOpen, setFilterOpen] = useState(false);
  const activeCount = countActiveFilters(filters);
  const isFiltered = activeCount > 0 || filters.search;

  const update = (patch: Partial<KanbanFilters>) => {
    onFiltersChange({ ...filters, ...patch });
  };

  return (
    <div className="flex items-center gap-2 px-6 pt-3 pb-3">
      {/* Search */}
      <div className="relative flex-1 max-w-xs">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Поиск по названию, клиенту, адресу…"
          value={filters.search}
          onChange={e => update({ search: e.target.value })}
          className="pl-9 h-9"
        />
        {filters.search && (
          <button
            onClick={() => update({ search: '' })}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Filters popover */}
      <Popover open={filterOpen} onOpenChange={setFilterOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="h-9 gap-1.5">
            <SlidersHorizontal size={14} />
            <span>Фильтры</span>
            {activeCount > 0 && (
              <Badge variant="secondary" className="ml-0.5 h-5 px-1.5 text-xs rounded-full">
                {activeCount}
              </Badge>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-80 p-0" align="start">
          <div className="p-3 border-b border-border flex items-center justify-between">
            <span className="typo-h3">Фильтры</span>
            {activeCount > 0 && (
              <Button
                variant="ghost" size="sm" className="h-7 text-xs"
                onClick={() => onFiltersChange({ ...emptyFilters, search: filters.search })}
              >
                Сбросить
              </Button>
            )}
          </div>
          <div className="p-3 space-y-4 max-h-[400px] overflow-y-auto">
            {/* Assignee */}
            <div>
              <Label className="typo-section-label text-xs mb-2 block">Ответственный</Label>
              <CheckboxGroup
                items={employees.map(e => e.id)}
                selected={filters.assigneeIds}
                onChange={v => update({ assigneeIds: v })}
                labels={Object.fromEntries(employees.map(e => [e.id, `${e.name} (${e.role})`])) as Record<string, string>}
              />
            </div>

            <Separator />

            {/* Priority */}
            <div>
              <Label className="typo-section-label text-xs mb-2 block">Приоритет</Label>
              <CheckboxGroup
                items={['critical', 'high', 'medium', 'low'] as ProjectPriority[]}
                selected={filters.priorities}
                onChange={v => update({ priorities: v })}
                labels={priorityLabels}
              />
            </div>

            <Separator />

            {/* Object type */}
            <div>
              <Label className="typo-section-label text-xs mb-2 block">Тип объекта</Label>
              <CheckboxGroup
                items={['construction', 'active'] as ObjectStatus[]}
                selected={filters.objectTypes}
                onChange={v => update({ objectTypes: v })}
                labels={objectTypeLabels}
              />
            </div>

            <Separator />

            {/* Systems */}
            <div>
              <Label className="typo-section-label text-xs mb-2 block">Системы</Label>
              <CheckboxGroup
                items={['fire', 'soue', 'video', 'access', 'alarm']}
                selected={filters.systems}
                onChange={v => update({ systems: v })}
                labels={systemLabels}
              />
            </div>

            <Separator />

            {/* Closed project outcomes */}
            <div>
              <Label className="typo-section-label text-xs mb-2 block">Закрытие проекта</Label>
              <CheckboxGroup
                items={['follow_up', 'archive'] as ('follow_up' | 'archive')[]}
                selected={filters.closureStatus}
                onChange={v => update({ closureStatus: v })}
                labels={{ follow_up: 'Связаться позже', archive: 'Архив: не связываться' }}
              />
            </div>

            <Separator />

            {/* Lead source */}
            <div>
              <Label className="typo-section-label text-xs mb-2 block">Источник</Label>
              <CheckboxGroup
                items={['cold_call', 'hot_call', 'website', 'agent', 'auction'] as LeadSource[]}
                selected={filters.leadSources}
                onChange={v => update({ leadSources: v })}
                labels={sourceLabels}
              />
            </div>

            <Separator />

            {/* Contract form */}
            <div>
              <Label className="typo-section-label text-xs mb-2 block">Тип договора</Label>
              <CheckboxGroup
                items={['ours', 'client', 'none'] as ContractStatus[]}
                selected={filters.contractForms}
                onChange={v => update({ contractForms: v })}
                labels={contractLabels}
              />
            </div>

            <Separator />

            {/* Payment status */}
            <div>
              <Label className="typo-section-label text-xs mb-2 block">Оплата</Label>
              <CheckboxGroup
                items={['paid', 'unpaid'] as ('paid' | 'unpaid')[]}
                selected={filters.paymentStatus.filter(status => status !== 'any')}
                onChange={v => update({ paymentStatus: v })}
                labels={{ paid: 'Оплачено', unpaid: 'Есть задолженность' }}
              />
            </div>
          </div>
        </PopoverContent>
      </Popover>

      {/* Sort */}
      <Select value={sortKey} onValueChange={(v) => onSortChange(v as SortKey)}>
        <SelectTrigger className="h-9 w-auto min-w-[200px] gap-1.5">
          <ArrowUpDown size={14} className="shrink-0 text-muted-foreground" />
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(sortLabels) as SortKey[]).map(key => (
            <SelectItem key={key} value={key}>{sortLabels[key]}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Counter */}
      {isFiltered && (
        <span className="typo-descriptor ml-1 whitespace-nowrap">
          {filteredCount} из {totalCount}
        </span>
      )}

      {/* Clear all */}
      {isFiltered && (
        <Button
          variant="ghost" size="sm" className="h-9 text-xs gap-1"
          onClick={() => { onFiltersChange(emptyFilters); }}
        >
          <X size={12} />
          Сбросить всё
        </Button>
      )}

      {/* Spacer + right side */}
      <div className="flex-1" />
      {children}
    </div>
  );
}
