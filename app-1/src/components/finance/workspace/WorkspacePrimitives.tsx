import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Wallet } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function StatStrip({ items }: { items: Array<{ label: string; value: string; tone?: 'green' | 'red' | 'amber' }> }) {
  return (
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="min-w-0 rounded-lg border bg-card px-3 py-2">
          <p className="truncate text-sm text-muted-foreground" title={item.label}>{item.label}</p>
          <p className={cn('mt-0.5 truncate text-lg font-semibold tabular-nums', item.tone === 'green' && 'text-emerald-700', item.tone === 'red' && 'text-red-700', item.tone === 'amber' && 'text-amber-700')}>
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}

export function StatusPill({ children, tone = 'border-slate-200 bg-slate-50 text-slate-700' }: { children: ReactNode; tone?: string }) {
  return <span className={cn('inline-flex max-w-full shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium leading-4', tone)}>{children}</span>;
}

export function SectionTitle({ title, count, action }: { title: string; count?: number; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="typo-h3">{title}{count !== undefined && <span className="ml-2 text-sm font-normal text-muted-foreground">{count}</span>}</h2>
      {action}
    </div>
  );
}

export function QuickFilters({ options, value, onChange }: {
  options: Array<{ label: string; value: string }>;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex max-w-full gap-1 overflow-x-auto rounded-md border bg-muted/30 p-1" role="group" aria-label="Быстрые фильтры">
      {options.map((option) => (
        <Button key={option.value} type="button" size="sm" variant={value === option.value ? 'secondary' : 'ghost'}
          aria-pressed={value === option.value} className="h-8 shrink-0 px-2.5 text-sm" onClick={() => onChange(option.value)}>
          {option.label}
        </Button>
      ))}
    </div>
  );
}

export function WorkspaceDetailSheet({ open, onOpenChange, title, description, status, amount, children }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  status?: { label: string; tone?: string };
  amount?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-[min(520px,94vw)] overflow-y-auto p-5 sm:max-w-[520px]">
        <SheetHeader className="pr-8 text-left">
          <div className="flex items-start justify-between gap-3">
            <SheetTitle className="min-w-0 break-words text-base">{title}</SheetTitle>
            {status && <StatusPill tone={status.tone}>{status.label}</StatusPill>}
          </div>
          {description && <SheetDescription className="text-xs">{description}</SheetDescription>}
        </SheetHeader>
        {amount !== undefined && <div className="mt-4 rounded-lg border bg-muted/30 px-4 py-3">{amount}</div>}
        <div className="mt-5 space-y-5">{children}</div>
      </SheetContent>
    </Sheet>
  );
}

export function EmptyState({ title, children, action, icon: Icon = Wallet, compact = false }: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
  compact?: boolean;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/15 px-5 text-center', compact ? 'py-5' : 'min-h-36 py-7')}>
      <span className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-primary/8 text-primary">
        <Icon size={18} aria-hidden="true" />
      </span>
      <p className="text-sm font-semibold">{title}</p>
      {children && <p className="mt-1 max-w-md text-xs text-muted-foreground">{children}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
