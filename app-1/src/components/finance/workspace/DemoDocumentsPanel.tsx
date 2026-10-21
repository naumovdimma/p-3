import { demoDocuments } from '@/services/finance-workspace-demo';
import { documentStatusLabels, money, shortDate } from '@/lib/finance-workspace';
import { StatusPill } from './WorkspacePrimitives';

export function DemoDocumentsPanel() {
  return (
    <details open className="rounded-lg border bg-card p-3">
      <summary className="cursor-pointer text-sm font-medium">Демо-данные · пример документов</summary>
      <p className="mt-2 text-xs text-muted-foreground">Синтетические записи для знакомства с интерфейсом. Они не являются документами 1С; приложенные к примерам имена файлов не соответствуют реальным файлам.</p>
      <div className="mt-3 space-y-2">
        {demoDocuments.map((document) => (
          <article key={document.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed p-3 text-sm">
            <span className="min-w-0"><span className="block truncate font-medium">{document.type} № {document.number} · {document.counterparty}</span><span className="block truncate text-xs text-muted-foreground">{document.contractNo} · {shortDate(document.date)} · файл в примере недоступен</span></span>
            <span className="flex shrink-0 items-center gap-2"><b className="tabular-nums">{money(document.amount)}</b><StatusPill>{documentStatusLabels[document.status]}</StatusPill></span>
          </article>
        ))}
      </div>
    </details>
  );
}
