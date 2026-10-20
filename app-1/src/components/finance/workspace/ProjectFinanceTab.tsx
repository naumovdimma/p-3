import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, ExternalLink, Search } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { projectsApi } from '@/services/api';
import { demoDocuments, demoFinanceProjects, demoPayments } from '@/services/finance-workspace-demo';
import { money, pillTone } from '@/lib/finance-workspace';
import type { DemoFinanceProject } from '@/types/finance-workspace';
import type { Project } from '@/types/project';
import { EmptyState, SectionTitle, StatusPill } from './WorkspacePrimitives';

const statusLabel = { stable: 'Стабильно', attention: 'Требует внимания', risk: 'Риск кассового разрыва' } as const;

export function ProjectFinanceTab() {
  const [projects, setProjects] = useState<DemoFinanceProject[]>(demoFinanceProjects.map((project) => ({ ...project, sampleProjectName: project.name })));
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [responsible, setResponsible] = useState('all');
  const [selected, setSelected] = useState<DemoFinanceProject | null>(null);
  const [crmListLoaded, setCrmListLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    projectsApi.getAll().then((crmProjects: Project[]) => {
      if (!active || !crmProjects.length) return;
      const linked = demoFinanceProjects.map((sample, index) => {
        const crmProject = crmProjects[index % crmProjects.length];
        return {
          ...sample,
          sampleProjectName: sample.name,
          crmProjectId: crmProject.id,
          number: crmProject.request_number || sample.number,
          name: crmProject.title || sample.name,
          customer: crmProject.client_name || sample.customer,
        };
      });
      setProjects(linked);
      setCrmListLoaded(true);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const rows = useMemo(() => projects.filter((project) => {
    const text = `${project.name} ${project.number} ${project.customer} ${project.responsible}`.toLowerCase();
    return (!query || text.includes(query.toLowerCase())) && (status === 'all' || project.status === status)
      && (responsible === 'all' || project.responsible === responsible);
  }), [projects, query, status, responsible]);
  const responsibleList = [...new Set(projects.map((project) => project.responsible))];

  const openProject = (project: DemoFinanceProject) => {
    const sample = demoFinanceProjects.find((item) => item.id === project.id);
    const expectedName = project.sampleProjectName ?? sample?.name ?? project.name;
    return {
      ...project,
      movements: demoPayments.filter((payment) => payment.projectName === expectedName),
      documents: demoDocuments.filter((document) => document.projectName === expectedName),
    };
  };
  const detail = selected ? openProject(selected) : null;

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="space-y-3 border-b p-3"><SectionTitle title="Денежные потоки по проектам" count={rows.length} />
          <p className="text-[11px] text-muted-foreground">Финансовые суммы и ответственные — тестовый пример. Названия и ссылки берутся из текущего списка проектов CRM, если он доступен.</p>
          <div className="flex flex-wrap gap-2"><div className="relative min-w-[220px] flex-1 sm:max-w-sm"><Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Название, номер, заказчик" className="h-9 pl-8 text-xs" /></div>
            <Select value={responsible} onValueChange={setResponsible}><SelectTrigger className="h-9 w-[190px] text-xs"><SelectValue placeholder="Ответственный" /></SelectTrigger><SelectContent><SelectItem value="all">Все ответственные</SelectItem>{responsibleList.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select>
            <Select value={status} onValueChange={setStatus}><SelectTrigger className="h-9 w-[205px] text-xs"><SelectValue placeholder="Финансовый статус" /></SelectTrigger><SelectContent><SelectItem value="all">Все статусы</SelectItem><SelectItem value="stable">Стабильно</SelectItem><SelectItem value="attention">Требует внимания</SelectItem><SelectItem value="risk">Риск кассового разрыва</SelectItem></SelectContent></Select>
          </div>
        </div>
        {rows.length ? <><div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[990px] text-left text-xs"><thead className="bg-muted/60 text-muted-foreground"><tr>{['Проект', 'Заказчик', 'Сумма договора', 'Получено', 'Ожидается', 'Расходы план', 'Расходы факт', 'Финансовый статус', ''].map((label) => <th key={label} className="px-3 py-2.5 font-medium">{label}</th>)}</tr></thead><tbody>{rows.map((project) => <tr key={project.id} className="border-t hover:bg-muted/30"><td className="px-3 py-3"><button type="button" className="text-left font-medium text-primary hover:underline" onClick={() => setSelected(project)}>{project.name}<span className="block font-normal text-[10px] text-muted-foreground">{project.number}</span></button></td><td className="px-3 py-3">{project.customer}</td><td className="px-3 py-3 tabular-nums">{money(project.contractAmount)}</td><td className="px-3 py-3 font-medium tabular-nums text-emerald-700">{money(project.received)}</td><td className="px-3 py-3 tabular-nums">{money(project.expected)}</td><td className="px-3 py-3 tabular-nums">{money(project.plannedExpenses)}</td><td className="px-3 py-3 tabular-nums">{money(project.actualExpenses)}</td><td className="px-3 py-3"><StatusPill tone={pillTone(project.status)}>{statusLabel[project.status]}</StatusPill></td><td className="px-3 py-3"><Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setSelected(project)}>Детали</Button></td></tr>)}</tbody></table></div>
          <div className="space-y-2 p-2 md:hidden">{rows.map((project) => <button key={project.id} type="button" onClick={() => setSelected(project)} className="w-full rounded-lg border bg-background p-3 text-left"><div className="flex items-start justify-between gap-2"><div><p className="font-semibold">{project.name}</p><p className="text-xs text-muted-foreground">{project.number} · {project.customer}</p></div><StatusPill tone={pillTone(project.status)}>{statusLabel[project.status]}</StatusPill></div><div className="mt-3 grid grid-cols-2 gap-2 text-xs"><span>Получено: <b>{money(project.received)}</b></span><span>Ожидается: <b>{money(project.expected)}</b></span><span>Расходы план: {money(project.plannedExpenses)}</span><span>Расходы факт: {money(project.actualExpenses)}</span></div></button>)}</div></>
          : <div className="p-4"><EmptyState title="Проекты по фильтрам не найдены">Если CRM недоступна, отображаются только независимые демонстрационные сценарии.</EmptyState></div>}
        <div className="border-t px-3 py-2 text-[10px] text-muted-foreground">{crmListLoaded ? 'Ссылки ведут в существующие карточки проектов; финансовые показатели остаются демонстрационными.' : 'CRM пока не вернула список проектов; примерные строки не связаны с реальными карточками.'}</div>
      </Card>

      <Sheet open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}><SheetContent className="w-[min(520px,94vw)] overflow-y-auto">
        {selected && detail && <><SheetHeader className="pr-8 text-left"><SheetTitle>{selected.name}</SheetTitle><SheetDescription>{selected.number} · финансовая детализация, демонстрационные суммы</SheetDescription></SheetHeader>
          <div className="mt-5 space-y-5">
            {selected.crmProjectId ? <a className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline" href={`/?project=${encodeURIComponent(selected.crmProjectId)}`}>Открыть существующую карточку CRM <ExternalLink size={13} /></a> : <p className="text-xs text-muted-foreground">Сценарий не связан с конкретной карточкой CRM.</p>}
            <div className="grid grid-cols-2 gap-2">{[["Сумма договора", selected.contractAmount], ["Поступило", selected.received], ["Ожидается", selected.expected], ["Расходы запланированы", selected.plannedExpenses], ["Расходы фактические", selected.actualExpenses]].map(([label, value]) => <div key={label} className="rounded-md border p-3"><p className="text-[11px] text-muted-foreground">{label} · демо</p><p className="mt-1 text-sm font-semibold tabular-nums">{money(Number(value))}</p></div>)}</div>
            <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Поступления и расходы · примеры</h3>{detail.movements.length ? <div className="space-y-2">{detail.movements.map((payment) => <div key={payment.id} className="flex items-center gap-2 rounded-md border p-2 text-xs"><span className={payment.type === 'income' ? 'text-emerald-700' : 'text-orange-700'}>{payment.type === 'income' ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}</span><span className="min-w-0 flex-1"><span className="block font-medium">{payment.purpose}</span><span className="text-muted-foreground">{payment.counterparty} · {payment.date}</span></span><b className="whitespace-nowrap tabular-nums">{money(payment.amount)}</b></div>)}</div> : <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">Нет демонстрационных платежей для этого примера.</p>}</section>
            <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Документы · примеры</h3>{detail.documents.length ? detail.documents.map((document) => <div key={document.id} className="flex justify-between gap-2 border-b py-2 text-xs"><span>{document.type} {document.number}</span><span className="text-muted-foreground">{money(document.amount)}</span></div>) : <p className="text-xs text-muted-foreground">Нет примерных документов.</p>}</section>
          </div>
        </>}
      </SheetContent></Sheet>
    </div>
  );
}
