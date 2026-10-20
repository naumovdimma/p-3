import type { ReactNode } from 'react';
import { BadgeAlert, Database, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';

export function DemoBanner() {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2">
        <BadgeAlert size={16} className="mt-0.5 shrink-0" />
        <span><strong>Демонстрационные данные.</strong> Примеры не синхронизированы с 1С и не являются фактическими операциями CRM.</span>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1.5 font-medium"><Database size={14} /> 1С: интеграция не подключена</span>
    </div>
  );
}

export function StatStrip({ items }: { items: Array<{ label: string; value: string; tone?: 'green' | 'red' | 'amber' }> }) {
  return (
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="rounded-lg border bg-card px-3 py-2.5">
          <p className="text-xs text-muted-foreground">{item.label}</p>
          <p className={cn('mt-1 text-base font-semibold tabular-nums', item.tone === 'green' && 'text-emerald-700', item.tone === 'red' && 'text-red-700', item.tone === 'amber' && 'text-amber-700')}>
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}

export function StatusPill({ children, tone = 'border-slate-200 bg-slate-50 text-slate-700' }: { children: ReactNode; tone?: string }) {
  return <span className={cn('inline-flex max-w-full items-center rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4', tone)}>{children}</span>;
}

export function SectionTitle({ title, count, action }: { title: string; count?: number; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-semibold">{title}{count !== undefined && <span className="ml-2 text-xs font-normal text-muted-foreground">{count}</span>}</h2>
      {action}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-36 flex-col items-center justify-center rounded-lg border border-dashed bg-card px-5 py-8 text-center">
      <Wallet size={20} className="mb-2 text-muted-foreground" />
      <p className="text-sm font-medium">{title}</p>
      {children && <p className="mt-1 max-w-md text-xs text-muted-foreground">{children}</p>}
    </div>
  );
}
