import { useEffect, useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Building2, Loader2, Plus, RefreshCw, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  objectsApi, subscribeObjects, refreshObjects,
} from '@/services/object-passports';
import {
  OBJECT_STATUS_LABELS, daysUntil, TU_WARNING_DAYS,
} from '@/types/object-passport';
import type { ObjectPassport, ObjectPassportStatus } from '@/types/object-passport';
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

export function ObjectsPage() {
  const [objects, setObjects] = useState<ObjectPassport[]>(objectsApi.list());
  const [objectsLoading, setObjectsLoading] = useState(true);
  const [objectsLoadError, setObjectsLoadError] = useState(false);
  const [objectsLoadAttempt, setObjectsLoadAttempt] = useState(0);
  const [projects, setProjects] = useState<Project[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [monthly, setMonthly] = useState<MonthlyProject[]>(monthlyApi.list());
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | ObjectPassportStatus>('all');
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(({ object: o, systems }) => {
      if (status !== 'all' && o.status !== status) return false;
      if (!q) return true;
      return [o.address, o.client_name, o.client_inn, o.tu_number, systems.join(' ')]
        .some(v => v?.toLowerCase().includes(q));
    });
  }, [rows, query, status]);

  const openObject = (o: ObjectPassport) => { setSelected(o); setSheetOpen(true); };

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 px-5 py-3 border-b border-border shrink-0">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Поиск по адресу, заказчику, ИНН, № ТУ, системе"
            className="pl-9"
          />
        </div>
        <Select value={status} onValueChange={v => setStatus(v as typeof status)}>
          <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Все статусы</SelectItem>
            {Object.entries(OBJECT_STATUS_LABELS).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v}</SelectItem>
            ))}
          </SelectContent>
        </Select>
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
              Паспортов объектов пока нет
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
