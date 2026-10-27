import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, ExternalLink, Search } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { projectsApi } from '@/services/api';
import { financePlansApi, type FinancePlanRecord } from '@/services/finance-plans';
import { demoFinanceProjects } from '@/services/finance-workspace-demo';
import { money, shortDate } from '@/lib/finance-workspace';
import type { Project } from '@/types/project';
import { EmptyState, QuickFilters, SectionTitle, StatusPill, WorkspaceDetailSheet } from './WorkspacePrimitives';

type ProjectFilter = 'data' | 'attention' | 'unmatched' | 'all';

const projectFilters = [
  { value: 'data', label: 'С данными' },
  { value: 'attention', label: 'Требуют внимания' },
  { value: 'unmatched', label: 'Без сопоставления' },
  { value: 'all', label: 'Все' },
];

function projectKey(value: string) {
  return value.trim().toLocaleLowerCase('ru-RU');
}

function plansForProject(project: Project, projects: Project[], plans: FinancePlanRecord[]) {
  const key = projectKey(project.title);
  const sameNameProjects = projects.filter((item) => projectKey(item.title) === key);
  if (sameNameProjects.length !== 1) return [];
  return plans.filter((plan) => plan.status === 'planned' && projectKey(plan.projectName) === key);
}

function projectStatusLabel(status: (typeof demoFinanceProjects)[number]['status']) {
  return status === 'stable' ? 'Стабильно' : status === 'risk' ? 'Риск' : 'Внимание';
}

function projectStatusTone(status: (typeof demoFinanceProjects)[number]['status']) {
  return status === 'stable'
    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
    : status === 'risk'
      ? 'border-rose-200 bg-rose-50 text-rose-700'
      : 'border-amber-200 bg-amber-50 text-amber-800';
}

export function ProjectFinanceTab() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [plans, setPlans] = useState<FinancePlanRecord[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ProjectFilter>('data');
  const [selected, setSelected] = useState<Project | null>(null);
  const [selectedDemo, setSelectedDemo] = useState<(typeof demoFinanceProjects)[number] | null>(null);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [plansLoading, setPlansLoading] = useState(true);
  const [projectsUnavailable, setProjectsUnavailable] = useState(false);
  const [plansUnavailable, setPlansUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    projectsApi.getAll().then((rows: Project[]) => {
      if (active) setProjects(rows);
    }).catch(() => {
      if (active) setProjectsUnavailable(true);
    }).finally(() => {
      if (active) setProjectsLoading(false);
    });
    financePlansApi.listAll().then((rows) => {
      if (active) setPlans(rows);
    }).catch(() => {
      if (active) setPlansUnavailable(true);
    }).finally(() => {
      if (active) setPlansLoading(false);
    });
    return () => { active = false; };
  }, []);

  const normalizedQuery = query.trim().toLocaleLowerCase('ru-RU');
  const matchingCrmProjects = projects.filter((project) =>
    `${project.request_number} ${project.title} ${project.client_name}`.toLocaleLowerCase('ru-RU').includes(normalizedQuery),
  );
  const matchingDemoProjects = demoFinanceProjects.filter((project) =>
    `${project.number} ${project.name} ${project.customer}`.toLocaleLowerCase('ru-RU').includes(normalizedQuery),
  );
  const crmProjectsWithPlans = matchingCrmProjects.filter((project) => plansForProject(project, projects, plans).length > 0);
  const visibleCrmProjects = projectsUnavailable ? [] : filter === 'all'
    ? matchingCrmProjects
    : filter === 'data' || filter === 'attention'
      ? crmProjectsWithPlans.filter((project) => filter === 'data' || plansForProject(project, projects, plans).some((plan) => plan.plannedDate < new Date().toISOString().slice(0, 10)))
      : [];
  const visibleDemoProjects = filter === 'attention'
    ? matchingDemoProjects.filter((project) => project.status !== 'stable')
    : filter === 'unmatched'
      ? matchingDemoProjects.filter((project) => !project.crmProjectId)
      : matchingDemoProjects;

  const selectedPlans = selected ? plansForProject(selected, projects, plans) : [];
  const visibleCount = visibleCrmProjects.length + visibleDemoProjects.length;

  return (
    <div className="space-y-3">
      <Card className="overflow-hidden shadow-sm shadow-slate-950/[0.02]">
        <div className="space-y-3 border-b border-border/70 p-3 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><SectionTitle title="Финансы проектов" count={visibleCount} /><p className="mt-0.5 text-xs text-muted-foreground">Факт 1С · планы CRM отображаются отдельно</p></div>
            <div className="relative min-w-[220px] sm:max-w-sm">
              <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input aria-label="Поиск проектов" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Проект, номер или заказчик" className="h-8 bg-card pl-8 text-sm" />
            </div>
          </div>
          <QuickFilters options={projectFilters} value={filter} onChange={(value) => setFilter(value as ProjectFilter)} />
          {projectsLoading && <p role="status" className="text-xs text-muted-foreground">Загружаются проекты CRM</p>}
          {projectsUnavailable && <p role="status" className="text-xs text-amber-800">Список проектов CRM временно недоступен</p>}
        </div>
        {visibleCount ? <>
          <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[920px] table-fixed text-left text-sm">
            <thead className="bg-muted/35 text-muted-foreground"><tr>
              <th className="w-[25%] px-4 py-2.5 text-xs font-medium">Проект</th><th className="w-[19%] px-3 py-2.5 text-xs font-medium">Заказчик</th><th className="w-[14%] px-3 py-2.5 text-right text-xs font-medium">Сумма договора</th><th className="w-[13%] px-3 py-2.5 text-right text-xs font-medium">Получено</th><th className="w-[16%] px-3 py-2.5 text-right text-xs font-medium">Осталось получить</th><th className="w-[13%] px-3 py-2.5 text-xs font-medium">Статус</th>
            </tr></thead>
            <tbody>{visibleCrmProjects.map((project) => <tr key={project.id} className="h-[58px] border-t border-border/60 transition-colors hover:bg-muted/25">
              <td className="truncate px-4 py-2.5"><button type="button" className="block w-full truncate text-left text-sm font-semibold text-primary hover:underline" title={project.title} onClick={() => setSelected(project)}>{project.title}</button><span className="block truncate text-xs text-muted-foreground">{project.request_number} · План CRM</span></td>
              <td className="truncate px-3 py-2.5 text-sm" title={project.client_name}>{project.client_name || '—'}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right text-sm tabular-nums text-muted-foreground">—</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right text-sm tabular-nums text-muted-foreground">—</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right text-sm tabular-nums text-muted-foreground">—</td>
              <td className="px-3 py-2.5"><StatusPill tone="border-violet-200 bg-violet-50 text-violet-700">Есть план CRM</StatusPill></td>
            </tr>)}
            {visibleDemoProjects.map((project) => <tr key={project.id} className="h-[58px] border-t border-border/60 transition-colors hover:bg-muted/25">
              <td className="truncate px-4 py-2.5"><button type="button" className="block w-full truncate text-left text-sm font-semibold text-primary hover:underline" onClick={() => setSelectedDemo(project)}>{project.name}</button><span className="block truncate text-xs text-muted-foreground">{project.number} · Факт 1С</span></td>
              <td className="truncate px-3 py-2.5 text-sm">{project.customer}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right text-sm font-medium tabular-nums">{money(project.contractAmount)}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right text-sm font-semibold tabular-nums text-emerald-700">{money(project.received)}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right text-sm font-medium tabular-nums">{money(Math.max(0, project.contractAmount - project.received))}</td>
              <td className="px-3 py-2.5"><StatusPill tone={projectStatusTone(project.status)}>{projectStatusLabel(project.status)}</StatusPill></td>
            </tr>)}</tbody>
          </table></div>
          <div className="space-y-2 p-2 md:hidden">
            {visibleCrmProjects.map((project) => <button key={project.id} type="button" onClick={() => setSelected(project)} className="w-full rounded-xl border border-border/70 bg-background p-3 text-left">
              <div className="flex items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate text-sm font-semibold">{project.title}</span><span className="block truncate text-xs text-muted-foreground">{project.request_number} · {project.client_name}</span></span><StatusPill tone="border-violet-200 bg-violet-50 text-violet-700">План CRM</StatusPill></div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs"><span>Сумма договора: <b>—</b></span><span>Получено: <b>—</b></span><span className="col-span-2">Осталось получить: <b>—</b></span></div>
            </button>)}
            {visibleDemoProjects.map((project) => <button key={project.id} type="button" onClick={() => setSelectedDemo(project)} className="w-full rounded-xl border border-border/70 bg-background p-3 text-left">
              <div className="flex items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate text-sm font-semibold">{project.name}</span><span className="block truncate text-xs text-muted-foreground">{project.number} · {project.customer}</span></span><StatusPill tone={projectStatusTone(project.status)}>{projectStatusLabel(project.status)}</StatusPill></div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs"><span>Сумма договора: <b>{money(project.contractAmount)}</b></span><span>Получено: <b className="text-emerald-700">{money(project.received)}</b></span><span className="col-span-2">Осталось получить: <b>{money(Math.max(0, project.contractAmount - project.received))}</b></span></div>
            </button>)}
          </div>
        </> : <div className="p-3 sm:p-4"><EmptyState title={normalizedQuery ? 'Проекты не найдены' : 'В этом фильтре нет проектов'} compact icon={Search} action={<button type="button" onClick={() => { setQuery(''); setFilter('all'); }} className="text-xs font-semibold text-primary hover:underline">Показать все проекты</button>}>Проекты без финансовых данных доступны в фильтре «Все».</EmptyState></div>}
      </Card>

      <WorkspaceDetailSheet open={!!selectedDemo} onOpenChange={(open) => { if (!open) setSelectedDemo(null); }} title={selectedDemo?.name ?? 'Проект'} description={selectedDemo ? `${selectedDemo.number} · факт 1С` : undefined} status={selectedDemo ? { label: projectStatusLabel(selectedDemo.status), tone: projectStatusTone(selectedDemo.status) } : undefined}>
        {selectedDemo && <>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Финансовая сводка · факт 1С</h3><div className="grid grid-cols-1 gap-2 sm:grid-cols-2"><FinanceValue label="Сумма договора" value={money(selectedDemo.contractAmount)} /><FinanceValue label="Получено" value={money(selectedDemo.received)} /><FinanceValue label="Осталось получить" value={money(Math.max(0, selectedDemo.contractAmount - selectedDemo.received))} /><FinanceValue label="Фактические расходы" value={money(selectedDemo.actualExpenses)} /></div></section>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">План CRM</h3><div className="grid grid-cols-1 gap-2 sm:grid-cols-2"><FinanceValue label="Плановые поступления" value={money(selectedDemo.expected)} /><FinanceValue label="Плановые расходы" value={money(selectedDemo.plannedExpenses)} /></div></section>
          <p className="rounded-md border border-border bg-muted/20 p-3 text-xs text-muted-foreground">Нет связи с карточкой проекта CRM.</p>
        </>}
      </WorkspaceDetailSheet>
      <WorkspaceDetailSheet open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}
        title={selected?.title ?? 'Проект'} description={selected ? `${selected.request_number} · CRM` : undefined}
        status={selected ? { label: selectedPlans.length ? 'Есть план CRM' : 'Финансовые данные не получены' } : undefined}>
        {selected && <>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">План и факт</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <FinanceValue label="Плановые поступления · CRM" value={plansLoading ? 'Загрузка…' : plansUnavailable ? 'Нет данных' : money(selectedPlans.filter((plan) => plan.direction === 'income').reduce((sum, plan) => sum + plan.amount, 0))} />
              <FinanceValue label="Фактические поступления · 1С" value="—" />
              <FinanceValue label="Плановые расходы · CRM" value={plansLoading ? 'Загрузка…' : plansUnavailable ? 'Нет данных' : money(selectedPlans.filter((plan) => plan.direction === 'expense').reduce((sum, plan) => sum + plan.amount, 0))} />
              <FinanceValue label="Фактические расходы · 1С" value="—" />
              <FinanceValue label="Сумма договора · 1С" value="—" />
              <FinanceValue label="Осталось получить · 1С" value="—" />
            </div>
          </section>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Плановые операции CRM</h3>
            {selectedPlans.length ? <div className="space-y-2">{selectedPlans.map((plan) => <div key={plan.id} className="flex items-center gap-2 rounded-md border p-2 text-xs"><span className={plan.direction === 'income' ? 'text-emerald-700' : 'text-amber-700'}>{plan.direction === 'income' ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}</span><span className="min-w-0 flex-1"><span className="block truncate font-medium">{plan.purpose}</span><span className="block truncate text-muted-foreground">{plan.counterparty} · {shortDate(plan.plannedDate)}</span></span><b className="shrink-0 tabular-nums">{money(plan.amount)}</b></div>)}</div>
              : <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">Для проекта нет однозначно связанных планов CRM.</p>}
          </section>
          <a className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline" href={`/?project=${encodeURIComponent(selected.id)}`}>Открыть проект в CRM <ExternalLink size={14} /></a>
        </>}
      </WorkspaceDetailSheet>
    </div>
  );
}

function FinanceValue({ label, value }: { label: string; value: string }) {
  return <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-sm font-semibold tabular-nums">{value}</p></div>;
}
