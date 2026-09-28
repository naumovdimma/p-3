import { useEffect, useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Building2, ChevronDown, Loader2, Plus, RefreshCw, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  objectsApi, subscribeObjects, refreshObjects,
} from '@/services/object-passports';
import {
  daysUntil, TU_WARNING_DAYS,
} from '@/types/object-passport';
import type { ObjectPassport } from '@/types/object-passport';
import { projectsApi } from '@/services/api';
import { getLeads } from '@/services/leads-data';
import { monthlyApi, subscribeMonthly } from '@/services/monthly-projects';
import type { Project } from '@/types/project';
import type { Lead } from '@/types/lead';
import type { MonthlyProject } from '@/types/monthly-project';
import {
  linkedProjectsFor, linkedMonthlyFor, linkedLeadsFor,
  objectSystems, objectContractEnd, objectLastAction, fetchProjectActivity,
  type ObjectLastAction,
} from '@/services/object-links';
import { ObjectPassportSheet } from './ObjectPassportSheet';
import { NewObjectModal } from './NewObjectModal';
import { useSearchParams } from '@/lib/router-compat';

const CONTRACT_WARNING_DAYS = 45;

type ContractTermFilter = 'all' | 'expired' | 'up_to_45' | '46_to_90' | 'over_90' | 'unset';

function matchesContractTerm(daysLeft: number | undefined, filter: ContractTermFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'unset') return daysLeft === undefined;
  if (daysLeft === undefined) return false;
  if (filter === 'expired') return daysLeft < 0;
  if (filter === 'up_to_45') return daysLeft >= 0 && daysLeft <= CONTRACT_WARNING_DAYS;
  if (filter === '46_to_90') return daysLeft > CONTRACT_WARNING_DAYS && daysLeft <= 90;
  return daysLeft > 90;
}

function engineerFilterValue(object: ObjectPassport): string {
  const id = object.responsible_engineer_id ?? object.responsible_engineer?.id;
  if (id) return `id:${id}`;
  const name = object.responsible_engineer?.name?.trim();
  return name ? `name:${name.toLocaleLowerCase('ru-RU')}` : 'unassigned';
}

export function ObjectsPage() {
  const [objects, setObjects] = useState<ObjectPassport[]>(objectsApi.list());
  const [objectsLoading, setObjectsLoading] = useState(true);
  const [objectsLoadError, setObjectsLoadError] = useState(false);
  const [objectsLoadAttempt, setObjectsLoadAttempt] = useState(0);
  const [projects, setProjects] = useState<Project[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [monthly, setMonthly] = useState<MonthlyProject[]>(monthlyApi.list());
  const [query, setQuery] = useState('');
  const [systemFilter, setSystemFilter] = useState('all');
  const [contractTermFilter, setContractTermFilter] = useState<ContractTermFilter>('all');
  const [customerFilter, setCustomerFilter] = useState('all');
  const [engineerFilters, setEngineerFilters] = useState<string[]>([]);
  const [selected, setSelected] = useState<ObjectPassport | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [activity, setActivity] = useState<Record<string, ObjectLastAction[]>>({});
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    let active = true;
    const load = async () => {
      setObjectsLoading(true);
      setObjectsLoadError(false);
      for (let attempt = 0; attempt < 4; attempt += 1) {
        await refreshObjects();
        if (!active) return;
        setObjects([...objectsApi.list()]);
        if (!objectsApi.getLoadError()) {
          setObjectsLoading(false);
          return;
        }
        if (attempt < 3) {
          await new Promise(resolve => globalThis.setTimeout(resolve, 500 * (attempt + 1)));
        }
      }
      if (active) {
        setObjectsLoadError(true);
        setObjectsLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [objectsLoadAttempt]);

  useEffect(() => {
    projectsApi.getAll().then(setProjects).catch(() => {});
    getLeads().then(setLeads).catch(() => {});
    void monthlyApi.refresh();
    const unsubObjects = subscribeObjects(() => setObjects([...objectsApi.list()]));
    const unsubMonthly = subscribeMonthly(() => setMonthly(monthlyApi.list()));
    return () => { unsubObjects(); unsubMonthly(); };
  }, []);

  useEffect(() => {
    const id = searchParams.get('object');
    if (!id || objects.length === 0) return;
    const object = objects.find((item) => String(item.id) === id);
    if (object) {
      setSelected(object);
      setSheetOpen(true);
    } else {
      setQuery(id);
    }
    setSearchParams({}, { replace: true });
  }, [objects, searchParams, setSearchParams]);

  // Активность (файлы, комментарии, выполненные задачи) по связанным проектам
  useEffect(() => {
    if (projects.length === 0) return;
    let alive = true;
    fetchProjectActivity(projects.map(p => String(p.id)))
      .then(res => { if (alive) setActivity(res); })
      .catch(() => {});
    return () => { alive = false; };
  }, [projects]);

  /** Производные данные (системы, контракт, последнее действие) по каждому объекту. */
  const rows = useMemo(() => objects.map((o) => {
    const oProjects = linkedProjectsFor(o, projects);
    const oMonthly = linkedMonthlyFor(o, monthly);
    const oLeads = linkedLeadsFor(o, leads, oProjects);
    return {
      object: o,
      systems: objectSystems(o, oProjects, oMonthly),
      contractEnd: objectContractEnd(oMonthly),
      lastAction: objectLastAction(o, oProjects, oMonthly, oLeads, activity),
    };
  }), [objects, projects, monthly, leads, activity]);

  const filterOptions = useMemo(() => {
    const systems = new Set<string>();
    const customers = new Map<string, string>();
    const engineers = new Map<string, string>();

    rows.forEach(({ object, systems: objectSystems }) => {
      objectSystems.forEach(system => systems.add(system));

      const customer = object.client_name?.trim();
      if (customer) customers.set(`customer:${customer.toLocaleLowerCase('ru-RU')}`, customer);

      const engineerValue = engineerFilterValue(object);
      const engineerName = object.responsible_engineer?.name?.trim()
        || (object.responsible_engineer_id ? `Инженер #${object.responsible_engineer_id}` : 'Не назначен');
      engineers.set(engineerValue, engineerName);
    });

    return {
      systems: [...systems].sort((a, b) => a.localeCompare(b, 'ru')),
      customers: [...customers.entries()].sort((a, b) => a[1].localeCompare(b[1], 'ru')),
      engineers: [...engineers.entries()].sort((a, b) => a[1].localeCompare(b[1], 'ru')),
    };
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(({ object: o, systems, contractEnd }) => {
      if (systemFilter !== 'all' && !systems.includes(systemFilter)) return false;

      const customerName = o.client_name?.trim();
      if (customerFilter === 'unassigned' && customerName) return false;
      if (customerFilter !== 'all' && customerFilter !== 'unassigned'
        && `customer:${customerName?.toLocaleLowerCase('ru-RU')}` !== customerFilter) return false;

      if (engineerFilters.length > 0 && !engineerFilters.includes(engineerFilterValue(o))) return false;
      if (!matchesContractTerm(daysUntil(contractEnd), contractTermFilter)) {
        return false;
      }

      if (!q) return true;
      return [o.address, o.client_name, o.client_inn, o.tu_number, systems.join(' ')]
        .some(v => v?.toLowerCase().includes(q));
    });
  }, [rows, query, systemFilter, contractTermFilter, customerFilter, engineerFilters]);

  const openObject = (o: ObjectPassport) => { setSelected(o); setSheetOpen(true); };

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* Toolbar */}
      <div className="flex flex-wrap items-end gap-2 px-5 py-3 border-b border-border shrink-0">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Поиск по адресу, заказчику, ИНН, № ТУ, системе"
            className="pl-9"
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="typo-descriptor text-muted-foreground">Вид работ</span>
          <Select value={systemFilter} onValueChange={setSystemFilter}>
            <SelectTrigger className="w-[170px]" aria-label="Фильтр по виду работ">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Все виды работ</SelectItem>
              {filterOptions.systems.map(system => (
                <SelectItem key={system} value={system}>{system}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <span className="typo-descriptor text-muted-foreground">Срок контракта</span>
          <Select value={contractTermFilter} onValueChange={v => setContractTermFilter(v as ContractTermFilter)}>
            <SelectTrigger className="w-[170px]" aria-label="Фильтр по сроку контракта">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Любой срок</SelectItem>
              <SelectItem value="expired">Истёк</SelectItem>
              <SelectItem value="up_to_45">До 45 дней</SelectItem>
              <SelectItem value="46_to_90">46–90 дней</SelectItem>
              <SelectItem value="over_90">Более 90 дней</SelectItem>
              <SelectItem value="unset">Не указан</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <span className="typo-descriptor text-muted-foreground">Заказчик</span>
          <Select value={customerFilter} onValueChange={setCustomerFilter}>
            <SelectTrigger className="w-[190px]" aria-label="Фильтр по заказчику">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Все заказчики</SelectItem>
              <SelectItem value="unassigned">Не указан</SelectItem>
              {filterOptions.customers.map(([value, label]) => (
                <SelectItem key={value} value={value}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <span className="typo-descriptor text-muted-foreground">Ответственный инженер</span>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className="w-[190px] justify-between font-normal"
                aria-label="Фильтр по ответственным инженерам"
              >
                <span className="truncate">
                  {engineerFilters.length === 0
                    ? 'Все инженеры'
                    : engineerFilters.length === 1
                      ? filterOptions.engineers.find(([value]) => value === engineerFilters[0])?.[1] ?? '1 инженер'
                      : `Выбрано: ${engineerFilters.length}`}
                </span>
                <ChevronDown size={16} className="ml-2 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[220px] p-2">
              <div className="mb-1 flex items-center justify-between px-2 py-1">
                <span className="typo-descriptor font-medium">Инженеры</span>
                {engineerFilters.length > 0 && (
                  <button
                    type="button"
                    className="typo-descriptor text-primary hover:underline"
                    onClick={() => setEngineerFilters([])}
                  >
                    Сбросить
                  </button>
                )}
              </div>
              <div className="max-h-64 space-y-1 overflow-y-auto">
                {filterOptions.engineers.map(([value, label]) => (
                  <label
                    key={value}
                    className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 typo-text hover:bg-accent"
                  >
                    <Checkbox
                      checked={engineerFilters.includes(value)}
                      onCheckedChange={checked => {
                        setEngineerFilters(current => checked
                          ? [...current, value]
                          : current.filter(item => item !== value))
                      }}
                      aria-label={label}
                    />
                    <span className="truncate">{label}</span>
                  </label>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus size={15} className="mr-1.5" /> Новый объект
        </Button>
      </div>

      {objectsApi.isLocalMode() && (
        <div className="px-5 py-2 typo-descriptor text-[hsl(var(--status-warning))] bg-[hsl(var(--status-warning-bg))] shrink-0">
          Раздел работает локально: API паспортов объектов ещё не задеплоен на сервер.
        </div>
      )}


      {/* Table */}
      <div className="flex-1 overflow-auto scrollbar-thin">
        {objectsLoading && objects.length === 0 ? (
          <div className="h-full flex items-center justify-center gap-2 text-sm text-muted-foreground" role="status" aria-live="polite">
            <Loader2 size={16} className="animate-spin" /> Загружаем объекты…
          </div>
        ) : objectsLoadError && objects.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-center px-6" role="alert">
            <p className="text-sm text-destructive">Не удалось загрузить объекты. Записи не удалены — проверьте соединение и повторите загрузку.</p>
            <Button variant="outline" size="sm" onClick={() => setObjectsLoadAttempt(value => value + 1)}>
              <RefreshCw size={14} className="mr-1.5" /> Повторить загрузку
            </Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-center px-6">
            <Building2 size={28} className="text-muted-foreground" />
            <p className="typo-text text-muted-foreground">
              {objects.length === 0 ? 'Паспортов объектов пока нет' : 'По выбранным фильтрам объекты не найдены'}
            </p>
          </div>
        ) : (
          <table className="w-full table-fixed">
            <colgroup>
              <col className="w-[210px]" />
              <col className="w-[180px]" />
              <col className="w-[170px]" />
              <col className="w-[150px]" />
              <col className="w-[130px]" />
              <col className="w-[110px]" />
              <col />
            </colgroup>
            <thead className="sticky top-0 bg-background border-b border-border">
              <tr className="text-left typo-descriptor text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Адрес</th>
                <th className="px-3 py-2.5 font-medium">Заказчик</th>
                <th className="px-3 py-2.5 font-medium">Ответственный инженер</th>
                <th className="px-3 py-2.5 font-medium">Система</th>
                <th className="px-3 py-2.5 font-medium">Контракт до</th>
                <th className="px-3 py-2.5 font-medium">ТУ</th>
                <th className="px-3 py-2.5 font-medium">Последнее действие</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(({ object: o, systems, contractEnd, lastAction }) => {
                const tuLeft = daysUntil(o.tu_expiry_date);
                const contractLeft = daysUntil(contractEnd);
                return (
                  <tr
                    key={o.id}
                    onClick={() => openObject(o)}
                    className="border-b border-border/60 cursor-pointer hover:bg-accent/50 transition-colors align-top"
                  >
                    <td className="px-5 py-3 typo-text">
                      <div className="flex items-center gap-2 min-w-0">
                        <Building2 size={14} className="text-muted-foreground shrink-0" />
                        <span className="truncate">{o.address || '—'}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 typo-text text-muted-foreground truncate">
                      {o.client_name || '—'}
                    </td>
                    <td className="px-3 py-3 typo-text truncate">
                      {o.responsible_engineer?.name || (
                        <span className="text-muted-foreground">Не назначен</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      {systems.length === 0 ? (
                        <span className="typo-text text-muted-foreground">—</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {systems.map(s => (
                            <Badge key={s} variant="outline" className="shrink-0">{s}</Badge>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 typo-text">
                      {contractEnd ? (
                        <div className="space-y-0.5">
                          <div>{new Date(contractEnd).toLocaleDateString('ru-RU')}</div>
                          <div
                            className={cn(
                              'typo-descriptor',
                              contractLeft !== undefined && contractLeft < 0
                                ? 'text-[hsl(var(--status-error))]'
                                : contractLeft !== undefined && contractLeft <= CONTRACT_WARNING_DAYS
                                  ? 'text-[hsl(var(--status-warning))]'
                                  : 'text-muted-foreground',
                            )}
                          >
                            {contractLeft === undefined
                              ? ''
                              : contractLeft < 0
                                ? `просрочен на ${Math.abs(contractLeft)} дн.`
                                : `осталось ${contractLeft} дн.`}
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 typo-text">
                      {o.tu_expiry_date ? (
                        <span
                          className={cn(
                            tuLeft !== undefined && tuLeft < 0
                              ? 'text-[hsl(var(--status-error))]'
                              : tuLeft !== undefined && tuLeft <= TU_WARNING_DAYS
                                ? 'text-[hsl(var(--status-warning))]'
                                : 'text-muted-foreground',
                          )}
                        >
                          до {new Date(o.tu_expiry_date).toLocaleDateString('ru-RU')}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 typo-text max-w-[260px]">
                      {lastAction ? (
                        <div className="space-y-0.5">
                          <div className="truncate">{lastAction.text}</div>
                          <div className="typo-descriptor text-muted-foreground">
                            {lastAction.date
                              ? new Date(lastAction.date).toLocaleString('ru-RU', {
                                  day: '2-digit', month: '2-digit', year: 'numeric',
                                  hour: '2-digit', minute: '2-digit',
                                })
                              : ''}
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <ObjectPassportSheet object={selected} open={sheetOpen} onOpenChange={setSheetOpen} />
      <NewObjectModal open={createOpen} onOpenChange={setCreateOpen} onCreated={openObject} />
    </div>
  );
}
