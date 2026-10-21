import { demoContracts } from '@/services/finance-workspace-demo';
import { money } from '@/lib/finance-workspace';
import { StatusPill } from './WorkspacePrimitives';

const exampleStatus: Record<string, string> = {
  ready: 'Готов к закрытию · пример',
  waiting: 'Ожидается · пример',
  closed: 'Закрыт · пример',
  error: 'Требует внимания · пример',
};

export function DemoClosingsPanel() {
  return (
    <details open className="rounded-lg border bg-card p-3">
      <summary className="cursor-pointer text-sm font-medium">Демо-данные · пример ежемесячных закрытий</summary>
      <p className="mt-2 text-xs text-muted-foreground">Все договоры, суммы и статусы ниже синтетические. Это не данные CRM или 1С; они не влияют на рабочую таблицу, задачи, заметки или сводку.</p>
      <div className="mt-3 space-y-2">
        {demoContracts.map((contract) => <article key={contract.id} className="rounded-md border border-dashed p-3">
          <div className="flex flex-wrap items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate text-sm font-medium">{contract.number} · {contract.counterparty}</span><span className="block truncate text-xs text-muted-foreground">{contract.service} · {contract.projectName}</span></span><StatusPill>{exampleStatus[contract.status] ?? 'Пример'}</StatusPill></div>
          <p className="mt-2 text-xs">Плановая сумма: <b className="tabular-nums">{money(contract.monthlyAmount)}</b></p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">{contract.cycles.map((cycle) => <span key={`${contract.id}-${cycle.month}`}>{cycle.month}: реализация — {cycle.realization}; УПД — {cycle.upd}; оплата — {cycle.payment}</span>)}</div>
        </article>)}
      </div>
    </details>
  );
}
