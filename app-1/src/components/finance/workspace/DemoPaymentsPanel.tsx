import { demoPayments } from '@/services/finance-workspace-demo';
import { money, paymentStatusLabels, shortDate } from '@/lib/finance-workspace';
import { StatusPill } from './WorkspacePrimitives';

export function DemoPaymentsPanel() {
  return (
    <details open className="rounded-lg border bg-card p-3">
      <summary className="cursor-pointer text-sm font-medium">Демо-данные · пример платежей</summary>
      <p className="mt-2 text-xs text-muted-foreground">
        Синтетические сценарии для знакомства с интерфейсом. Они не являются данными 1С и не участвуют в фильтрах, сводках или прогнозе.
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {demoPayments.map((payment) => (
          <article key={payment.id} className="rounded-md border border-dashed p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{payment.counterparty}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{payment.purpose}</p>
              </div>
              <StatusPill>{paymentStatusLabels[payment.status]}</StatusPill>
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 text-xs">
              <span className="truncate text-muted-foreground">{shortDate(payment.date)} · {payment.projectName}</span>
              <b className="shrink-0 tabular-nums">{payment.type === 'income' ? '+' : '−'}{money(payment.amount)}</b>
            </div>
          </article>
        ))}
      </div>
    </details>
  );
}
