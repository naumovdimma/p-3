import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, ExternalLink, Search } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { projectsApi } from '@/services/api';
import { financePlansApi, type FinancePlanRecord } from '@/services/finance-plans';
import { demoFinanceProjects } from '@/services/finance-workspace-demo';
import { money, shortDate } from '@/lib/finance-workspace';
import type { Project } from '@/types/project';
import { EmptyState, SectionTitle, StatusPill, WorkspaceDetailSheet } from './WorkspacePrimitives';

function projectKey(value: string) {
  return value.trim().toLocaleLowerCase('ru-RU');
}

function plansForProject(project: Project, projects: Project[], plans: FinancePlanRecord[]) {
  const key = projectKey(project.title);
  const sameNameProjects = projects.filter((item) => projectKey(item.title) === key);
  if (sameNameProjects.length !== 1) return [];
  return plans.filter((plan) => plan.status === 'planned' && projectKey(plan.projectName) === key);
}

export function ProjectFinanceTab() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [plans, setPlans] = useState<FinancePlanRecord[]>([]);
  const [query, setQuery] = useState('');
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

  const rows = useMemo(() => projects.filter((project) =>
    `${project.request_number} ${project.title} ${project.client_name}`.toLowerCase().includes(query.toLowerCase()),
  ), [projects, query]);
  const visibleCrmProjects = projectsUnavailable ? [] : rows;
  const visibleDemoProjects = demoFinanceProjects.filter((project) =>
    `${project.number} ${project.name} ${project.customer}`.toLowerCase().includes(query.toLowerCase()),
  );

  const selectedPlans = selected ? plansForProject(selected, projects, plans) : [];
  const unallocatedPlans = plans.filter((plan) => plan.status === 'planned' && !projects.some((project) =>
    projectKey(project.title) === projectKey(plan.projectName)
      && projects.filter((item) => projectKey(item.title) === projectKey(plan.projectName)).length === 1,
  ));

  return (
    <div className="space-y-3">
      <Card className="overflow-hidden">
        <div className="space-y-3 border-b p-3">
          <div><SectionTitle title="Финансы проектов · факты 1С и демо-примеры" count={visibleCrmProjects.length + visibleDemoProjects.length} /><p className="mt-1 text-xs text-muted-foreground">Примеры с пометкой «Демо» показывают вид входящих данных 1С и не являются реальными финансовыми фактами.</p>
            {projectsLoading && <p role="status" className="mt-1 text-xs text-muted-foreground">Список проектов CRM загружается; демопримеры уже показаны.</p>}
            {projectsUnavailable && <p role="status" className="mt-1 text-xs text-amber-800">Список проектов CRM недоступен; ниже показаны только демопримеры.</p>}
          </div>
          <div className="relative min-w-[220px] sm:max-w-sm">
            <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Поиск проектов" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Проект, номер или заказчик" className="h-8 bg-card pl-8 text-sm" />
          </div>
        </div>
        {visibleCrmProjects.length || visibleDemoProjects.length ? <>
              <div className="hidden overflow-hidden md:block"><table className="w-full table-fixed text-left text-sm">
                <thead className="bg-muted/60 text-muted-foreground"><tr>
                  <th className="w-[24%] px-3 py-2.5 font-medium">Проект</th><th className="w-[18%] px-3 py-2.5 font-medium">Заказчик</th><th className="w-[14%] px-2 py-2.5 text-right font-medium">Сумма договора</th><th className="w-[14%] px-2 py-2.5 text-right font-medium">Получено</th><th className="w-[16%] px-2 py-2.5 text-right font-medium">Осталось получить</th><th className="w-[14%] px-2 py-2.5 font-medium">Статус</th>
                </tr></thead>
                <tbody>{visibleCrmProjects.map((project) => <tr key={project.id} className="h-12 border-t hover:bg-muted/30">
                  <td className="truncate px-3 py-2.5"><button type="button" className="block w-full truncate text-left font-medium text-primary hover:underline" title={project.title} onClick={() => setSelected(project)}>{project.title}</button><span className="block truncate text-xs text-muted-foreground">{project.request_number}</span></td>
                  <td className="truncate px-3 py-2.5" title={project.client_name}>{project.client_name || 'Нет данных'}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-muted-foreground">Нет данных</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-muted-foreground">Нет данных</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-muted-foreground">Нет данных</td>
                  <td className="px-3 py-2.5"><StatusPill>Нет данных из 1С</StatusPill></td>
                </tr>)}
                {visibleDemoProjects.map((project) => <tr key={project.id} className="h-12 border-t bg-violet-50/30 hover:bg-violet-50/60">
                  <td className="truncate px-3 py-2.5"><button type="button" className="block w-full truncate text-left font-medium text-primary hover:underline" onClick={() => setSelectedDemo(project)}>{project.name} <span className="text-violet-700">· Демо</span></button><span className="block truncate text-xs text-muted-foreground">{project.number}</span></td>
                  <td className="truncate px-3 py-2.5">{project.customer}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums">{money(project.contractAmount)}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums text-emerald-700">{money(project.received)}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums">{money(Math.max(0, project.contractAmount - project.received))}</td>
                  <td className="px-3 py-2.5"><StatusPill tone="border-violet-200 bg-violet-50 text-violet-800">{project.status} · Демо</StatusPill></td>
                </tr>)}
                </tbody>
              </table></div>
              <div className="space-y-2 p-2 md:hidden">{visibleCrmProjects.map((project) => <button key={project.id} type="button" onClick={() => setSelected(project)} className="w-full rounded-lg border bg-background p-3 text-left">
                <div className="flex items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate text-sm font-semibold">{project.title}</span><span className="block truncate text-xs text-muted-foreground">{project.request_number} · {project.client_name}</span></span><StatusPill>Нет данных из 1С</StatusPill></div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs"><span>Сумма договора: <b>Нет данных</b></span><span>Получено: <b>Нет данных</b></span><span className="col-span-2">Осталось получить: <b>Нет данных</b></span></div>
              </button>)}{visibleDemoProjects.map((project) => <button key={project.id} type="button" onClick={() => setSelectedDemo(project)} className="w-full rounded-lg border border-violet-200 bg-violet-50/30 p-3 text-left">
                <div className="flex items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate text-sm font-semibold">{project.name} · Демо</span><span className="block truncate text-xs text-muted-foreground">{project.number} · {project.customer}</span></span><StatusPill tone="border-violet-200 bg-violet-50 text-violet-800">Из 1С · Демо</StatusPill></div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs"><span>Сумма договора: <b>{money(project.contractAmount)}</b></span><span>Получено: <b>{money(project.received)}</b></span><span className="col-span-2">Осталось получить: <b>{money(Math.max(0, project.contractAmount - project.received))}</b></span></div>
              </button>)}</div>
            </>
          : <div className="p-4"><EmptyState title={query ? 'Проекты не найдены' : 'Демопримеры не найдены'}>{query ? 'Измените поисковый запрос.' : 'В этом разделе пока нет строк для отображения.'}</EmptyState></div>}
        <div className="border-t px-3 py-2 text-xs text-muted-foreground">{plansLoading ? 'Загружаем планы CRM…' : plansUnavailable ? 'Планы CRM недоступны; сводка плановых поступлений и расходов скрыта.' : `${unallocatedPlans.length} плановых операций не сопоставлены с единственным проектом CRM и не распределены.`}</div>
      </Card>

      <WorkspaceDetailSheet open={!!selectedDemo} onOpenChange={(open) => { if (!open) setSelectedDemo(null); }} title={selectedDemo ? `${selectedDemo.name} · Демо` : 'Проект'} description={selectedDemo ? `${selectedDemo.number} · пример данных из 1С` : undefined} status={selectedDemo ? { label: `${selectedDemo.status} · демо` } : undefined}>
        {selectedDemo && <>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Факты · демо-выгрузка 1С</h3><div className="grid grid-cols-1 gap-2 sm:grid-cols-2"><FinanceValue label="Сумма договора" value={money(selectedDemo.contractAmount)} /><FinanceValue label="Получено из 1С" value={money(selectedDemo.received)} /><FinanceValue label="Осталось получить" value={money(Math.max(0, selectedDemo.contractAmount - selectedDemo.received))} /><FinanceValue label="Фактические расходы · 1С" value={money(selectedDemo.actualExpenses)} /></div></section>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">План CRM</h3><div className="grid grid-cols-1 gap-2 sm:grid-cols-2"><FinanceValue label="Плановые поступления" value={money(selectedDemo.expected)} /><FinanceValue label="Плановые расходы" value={money(selectedDemo.plannedExpenses)} /></div></section>
          <p className="rounded-md border border-violet-200 bg-violet-50 p-3 text-xs text-violet-900">Это вымышленные данные для демонстрации будущего вида интеграции. К реальной карточке проекта CRM не привязаны.</p>
        </>}
      </WorkspaceDetailSheet>
      <WorkspaceDetailSheet open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}
        title={selected?.title ?? 'Проект'} description={selected ? `${selected.request_number} · CRM` : undefined}
        status={selected ? { label: 'Финансовые данные из 1С не получены' } : undefined}>
        {selected && <>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">План и факт</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <FinanceValue label="Плановые поступления · CRM" value={plansLoading ? 'Загрузка…' : plansUnavailable ? 'Нет данных' : money(selectedPlans.filter((plan) => plan.direction === 'income').reduce((sum, plan) => sum + plan.amount, 0))} />
              <FinanceValue label="Фактические поступления · 1С" value="Нет данных" />
              <FinanceValue label="Плановые расходы · CRM" value={plansLoading ? 'Загрузка…' : plansUnavailable ? 'Нет данных' : money(selectedPlans.filter((plan) => plan.direction === 'expense').reduce((sum, plan) => sum + plan.amount, 0))} />
              <FinanceValue label="Фактические расходы · 1С" value="Нет данных" />
              <FinanceValue label="Сумма договора · 1С" value="Нет данных" />
              <FinanceValue label="Осталось получить · 1С" value="Нет данных" />
            </div>
            <p className="mt-2 rounded-md border border-dashed p-3 text-xs text-muted-foreground">Плановые операции CRM показаны только по точному уникальному названию проекта. Данные 1С не подключены, поэтому факт и остаток не рассчитываются.</p>
          </section>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Плановые операции CRM</h3>
            {selectedPlans.length ? <div className="space-y-2">{selectedPlans.map((plan) => <div key={plan.id} className="flex items-center gap-2 rounded-md border p-2 text-xs"><span className={plan.direction === 'income' ? 'text-emerald-700' : 'text-amber-700'}>{plan.direction === 'income' ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}</span><span className="min-w-0 flex-1"><span className="block truncate font-medium">{plan.purpose}</span><span className="block truncate text-muted-foreground">{plan.counterparty} · {shortDate(plan.plannedDate)}</span></span><b className="shrink-0 tabular-nums">{money(plan.amount)}</b></div>)}</div>
              : <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">Для этого проекта нет однозначно связанных активных планов CRM.</p>}
          </section>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Документы и нераспределённые расходы</h3><p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">Документы и фактические расходы из 1С пока не получены. Суммы, которые нельзя надёжно связать с проектом, не назначаются ему автоматически.</p></section>
          <a className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline" href={`/?project=${encodeURIComponent(selected.id)}`}>Открыть проект в CRM <ExternalLink size={14} /></a>
        </>}
      </WorkspaceDetailSheet>
    </div>
  );
}

function FinanceValue({ label, value }: { label: string; value: string }) {
  return <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-sm font-semibold tabular-nums">{value}</p></div>;
}
