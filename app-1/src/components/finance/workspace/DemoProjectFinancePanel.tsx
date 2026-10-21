import { demoFinanceProjects } from '@/services/finance-workspace-demo';
import { money } from '@/lib/finance-workspace';
import { StatusPill } from './WorkspacePrimitives';

export function DemoProjectFinancePanel() {
  return (
    <details open className="rounded-lg border bg-card p-3">
      <summary className="cursor-pointer text-sm font-medium">Демо-данные · пример финансов проекта</summary>
      <p className="mt-2 text-xs text-muted-foreground">Все данные ниже синтетические и не связаны с карточками CRM или учётными данными 1С. Они не участвуют в рабочих итогах.</p>
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        {demoFinanceProjects.map((project) => <article key={project.id} className="rounded-md border border-dashed p-3">
          <div className="flex items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate text-sm font-medium">{project.name}</span><span className="block truncate text-xs text-muted-foreground">{project.number} · {project.customer}</span></span><StatusPill>Пример</StatusPill></div>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-xs"><div><dt className="text-muted-foreground">Договор</dt><dd className="font-medium tabular-nums">{money(project.contractAmount)}</dd></div><div><dt className="text-muted-foreground">Получено</dt><dd className="font-medium tabular-nums">{money(project.received)}</dd></div><div><dt className="text-muted-foreground">Плановые расходы</dt><dd className="font-medium tabular-nums">{money(project.plannedExpenses)}</dd></div><div><dt className="text-muted-foreground">Расходы в примере</dt><dd className="font-medium tabular-nums">{money(project.actualExpenses)}</dd></div></dl>
        </article>)}
      </div>
    </details>
  );
}
