import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, ExternalLink, Search } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { projectsApi } from '@/services/api';
import { demoDocuments, demoFinanceProjects, demoPayments } from '@/services/finance-workspace-demo';
import { money, pillTone } from '@/lib/finance-workspace';
import type { DemoFinanceProject } from '@/types/finance-workspace';
import type { Project } from '@/types/project';
import { EmptyState, SectionTitle, StatusPill, WorkspaceDetailSheet } from './WorkspacePrimitives';

const statusLabel = { stable: 'Стабильно', attention: 'Требует внимания', risk: 'Риск' } as const;

export function ProjectFinanceTab() {
  const [projects, setProjects] = useState<DemoFinanceProject[]>(demoFinanceProjects.map((project) => ({ ...project, sampleProjectName: project.name })));
  const [crmProjects, setCrmProjects] = useState<Project[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [responsible, setResponsible] = useState('all');
  const [selected, setSelected] = useState<DemoFinanceProject | null>(null);
  const [crmListLoaded, setCrmListLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    projectsApi.getAll().then((items: Project[]) => {
      if (!active) return;
      setCrmProjects(items);
      setProjects(demoFinanceProjects.map((sample) => {
        const match = items.find((project) => project.title?.trim().toLowerCase() === sample.name.trim().toLowerCase());
        return match ? { ...sample, sampleProjectName: sample.name, crmProjectId: match.id, number: match.request_number || sample.number, name: match.title || sample.name, customer: match.client_name || sample.customer } : { ...sample, sampleProjectName: sample.name };
      }));
      setCrmListLoaded(true);
    }).catch(() => { if (active) setCrmListLoaded(true); });
    return () => { active = false; };
  }, []);

  const rows = useMemo(() => projects.filter((project) => {
    const text = `${project.name} ${project.number} ${project.customer} ${project.responsible}`.toLowerCase();
    return (!query || text.includes(query.toLowerCase())) && (status === 'all' || project.status === status)
      && (responsible === 'all' || project.responsible === responsible);
  }), [projects, query, status, responsible]);
  const responsibleList = [...new Set(projects.map((project) => project.responsible))];

  const detail = selected ? {
    ...selected,
    movements: demoPayments.filter((payment) => payment.projectName === (selected.sampleProjectName ?? selected.name)),
    documents: demoDocuments.filter((document) => document.projectName === (selected.sampleProjectName ?? selected.name)),
  } : null;
  const selectedRemaining = selected ? Math.max(0, selected.contractAmount - selected.received) : 0;

  return (
    <div className="space-y-3">
      <Card className="overflow-hidden">
        <div className="space-y-3 border-b p-3">
          <div><SectionTitle title="Финансы проектов" count={rows.length} /><p className="mt-1 text-[11px] text-muted-foreground">Все суммы — демонстрационные. Ссылки показываются только при точном совпадении с существующим проектом CRM.</p></div>
          <div className="flex flex-wrap gap-2 rounded-md bg-muted/20 p-2">
            <div className="relative min-w-[220px] flex-1 sm:max-w-sm"><Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Проект, номер или заказчик" className="h-8 bg-card pl-8 text-xs" /></div>
            <Select value={responsible} onValueChange={setResponsible}><SelectTrigger aria-label="Ответственный" className="h-8 w-[180px] bg-card text-xs"><SelectValue placeholder="Ответственный" /></SelectTrigger><SelectContent><SelectItem value="all">Все ответственные</SelectItem>{responsibleList.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select>
            <Select value={status} onValueChange={setStatus}><SelectTrigger aria-label="Финансовый статус" className="h-8 w-[190px] bg-card text-xs"><SelectValue placeholder="Финансовый статус" /></SelectTrigger><SelectContent><SelectItem value="all">Все статусы</SelectItem><SelectItem value="stable">Стабильно</SelectItem><SelectItem value="attention">Требует внимания</SelectItem><SelectItem value="risk">Риск</SelectItem></SelectContent></Select>
          </div>
        </div>
        {rows.length ? <>
          <div className="hidden md:block"><table className="w-full table-fixed text-left text-xs">
            <thead className="bg-muted/60 text-muted-foreground"><tr><th className="w-[28%] px-3 py-2.5 font-medium">Проект</th><th className="w-[22%] px-3 py-2.5 font-medium">Заказчик</th><th className="w-[150px] px-3 py-2.5 text-right font-medium">Договор</th><th className="w-[145px] px-3 py-2.5 text-right font-medium">Получено</th><th className="w-[155px] px-3 py-2.5 text-right font-medium">Осталось получить</th><th className="w-[150px] px-3 py-2.5 font-medium">Статус</th></tr></thead>
            <tbody>{rows.map((project) => {
              const remaining = Math.max(0, project.contractAmount - project.received);
              return <tr key={project.id} className="h-12 border-t hover:bg-muted/30"><td className="truncate px-3 py-2.5"><button type="button" className="block w-full truncate text-left font-medium text-primary hover:underline" title={project.name} onClick={() => setSelected(project)}>{project.name}</button><span className="block truncate text-[10px] text-muted-foreground">{project.number} · демо</span></td><td className="truncate px-3 py-2.5" title={project.customer}>{project.customer}</td><td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{money(project.contractAmount)}</td><td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums text-emerald-700">{money(project.received)}</td><td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{money(remaining)}</td><td className="px-3 py-2.5"><StatusPill tone={pillTone(project.status)}>{statusLabel[project.status]}</StatusPill></td></tr>;
            })}</tbody>
          </table></div>
          <div className="space-y-2 p-2 md:hidden">{rows.map((project) => <button key={project.id} type="button" onClick={() => setSelected(project)} className="w-full rounded-lg border bg-background p-3 text-left"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate font-semibold">{project.name}</p><p className="truncate text-xs text-muted-foreground">{project.number} · {project.customer}</p></div><StatusPill tone={pillTone(project.status)}>{statusLabel[project.status]}</StatusPill></div><div className="mt-3 grid grid-cols-2 gap-2 text-xs"><span>Договор: <b>{money(project.contractAmount)}</b></span><span>Получено: <b>{money(project.received)}</b></span><span className="col-span-2">Осталось получить: <b>{money(Math.max(0, project.contractAmount - project.received))}</b></span></div></button>)}</div>
        </> : <div className="p-4"><EmptyState title="Проекты по фильтрам не найдены">Уточните поиск или сбросьте статус.</EmptyState></div>}
        <div className="border-t px-3 py-2 text-[10px] text-muted-foreground">{crmListLoaded ? `${crmProjects.length} проектов доступно в CRM; примерные финансы с ними автоматически не связываются.` : 'Список CRM загружается; примерные суммы не привязаны к реальным проектам.'}</div>
      </Card>

      <WorkspaceDetailSheet open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}
        title={selected?.name ?? 'Проект'} description={selected ? `${selected.number} · демонстрационные суммы` : undefined}
        status={selected ? { label: statusLabel[selected.status], tone: pillTone(selected.status) } : undefined}
        amount={selected && <><p className="text-[11px] text-muted-foreground">Осталось получить</p><p className="mt-1 text-2xl font-semibold tabular-nums">{money(selectedRemaining)}</p></>}>
        {selected && detail && <>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Финансовые показатели · демо</h3><div className="grid grid-cols-2 gap-2">{[["Сумма договора", selected.contractAmount], ["Получено", selected.received], ["Осталось получить", selectedRemaining], ["Расходы план", selected.plannedExpenses], ["Расходы факт", selected.actualExpenses]].map(([label, value]) => <div key={label} className="rounded-md border p-3"><p className="text-[10px] text-muted-foreground">{label}</p><p className="mt-1 text-xs font-semibold tabular-nums">{money(Number(value))}</p></div>)}</div></section>
          {selected.crmProjectId ? <a className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline" href={`/?project=${encodeURIComponent(selected.crmProjectId)}`}>Открыть существующую карточку CRM <ExternalLink size={13} /></a> : <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">Для этого демонстрационного примера не найдено однозначного проекта CRM. Ссылка не назначена, чтобы не открыть чужую карточку.</p>}
          <MovementSection title="Поступления" rows={detail.movements.filter((payment) => payment.type === 'income')} />
          <MovementSection title="Расходы" rows={detail.movements.filter((payment) => payment.type === 'expense')} />
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Связанные документы · примеры</h3>{detail.documents.length ? detail.documents.map((document) => <div key={document.id} className="flex justify-between gap-2 border-b py-2 text-xs"><span>{document.type} № {document.number}</span><span className="shrink-0 text-muted-foreground">{money(document.amount)}</span></div>) : <p className="text-xs text-muted-foreground">Для этого примера документов нет.</p>}</section>
        </>}
      </WorkspaceDetailSheet>
    </div>
  );
}

function MovementSection({ title, rows }: { title: string; rows: typeof demoPayments }) {
  return <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title} · примеры</h3>{rows.length ? <div className="space-y-2">{rows.map((payment) => <div key={payment.id} className="flex items-center gap-2 rounded-md border p-2 text-xs"><span className={payment.type === 'income' ? 'text-emerald-700' : 'text-red-700'}>{payment.type === 'income' ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}</span><span className="min-w-0 flex-1"><span className="block truncate font-medium">{payment.purpose}</span><span className="text-muted-foreground">{payment.counterparty} · {payment.date}</span></span><b className="whitespace-nowrap tabular-nums">{money(payment.amount)}</b></div>)}</div> : <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">Нет демонстрационных операций.</p>}</section>;
}
