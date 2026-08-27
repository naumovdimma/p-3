import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { mockProjectEconomics } from '@/services/finance-data';
import { cn } from '@/lib/utils';
import { ArrowDown, ArrowUp, TrendingDown, TrendingUp } from 'lucide-react';

interface Props {
  onClose: () => void;
}

function fmt(n: number) {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(n);
}

export function ProjectEconomicsModal({ onClose }: Props) {
  const p = mockProjectEconomics;
  const totalIncome = p.incomes.reduce((s, i) => s + i.amount, 0);
  const totalDirect = p.directCosts.reduce((s, i) => s + i.amount, 0);
  const totalIndirect = p.indirectCosts.reduce((s, i) => s + i.amount, 0);
  const totalCost = totalDirect + totalIndirect;
  const deviation = p.actualProfit - p.plannedProfit;
  const isPositive = deviation >= 0;

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent className="max-w-xl bg-white dark:bg-card">
        <DialogHeader>
          <DialogTitle className="typo-h2">{p.name}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Summary cards row */}
          <div className="grid grid-cols-3 gap-3">
            <SummaryCard label="Доходы" value={totalIncome} variant="success" />
            <SummaryCard label="Расходы" value={totalCost} variant="error" />
            <SummaryCard label="Прибыль (факт)" value={p.actualProfit} variant={isPositive ? 'success' : 'warning'} />
          </div>

          {/* Incomes */}
          <SectionBlock
            title="Доходы"
            items={p.incomes}
            total={totalIncome}
            accentColor="bg-[hsl(var(--status-success))]"
          />

          {/* Direct costs */}
          <SectionBlock
            title="Прямые расходы"
            items={p.directCosts}
            total={totalDirect}
            accentColor="bg-[hsl(var(--status-error))]"
          />

          {/* Indirect costs */}
          <SectionBlock
            title="Косвенные расходы"
            items={p.indirectCosts}
            total={totalIndirect}
            accentColor="bg-[hsl(var(--status-warning))]"
          />

          {/* Profit comparison */}
          <div className="rounded-lg border border-border p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="typo-descriptor">План из КП</p>
                <p className="typo-h3 tabular-nums mt-0.5">{fmt(p.plannedProfit)}</p>
              </div>
              <div className="flex flex-col items-center px-4">
                {isPositive
                  ? <TrendingUp size={20} className="text-[hsl(var(--status-success))]" />
                  : <TrendingDown size={20} className="text-[hsl(var(--status-error))]" />
                }
                <span className={cn(
                  'typo-text font-medium tabular-nums mt-0.5',
                  isPositive ? 'text-[hsl(var(--status-success))]' : 'text-[hsl(var(--status-error))]'
                )}>
                  {isPositive ? '+' : ''}{fmt(deviation)}
                </span>
              </div>
              <div className="text-right">
                <p className="typo-descriptor">Факт</p>
                <p className={cn(
                  'typo-h3 tabular-nums mt-0.5',
                  isPositive ? 'text-[hsl(var(--status-success))]' : 'text-[hsl(var(--status-error))]'
                )}>
                  {fmt(p.actualProfit)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SummaryCard({ label, value, variant }: { label: string; value: number; variant: 'success' | 'error' | 'warning' }) {
  const colors = {
    success: 'bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success))]',
    error: 'bg-[hsl(var(--status-error-bg))] text-[hsl(var(--status-error))]',
    warning: 'bg-[hsl(var(--status-warning-bg))] text-[hsl(var(--status-warning))]',
  };
  return (
    <div className={cn('rounded-lg p-3', colors[variant])}>
      <p className="typo-descriptor" style={{ color: 'inherit', opacity: 0.7 }}>{label}</p>
      <p className="typo-h3 tabular-nums mt-0.5 font-semibold" style={{ color: 'inherit' }}>{fmt(value)}</p>
    </div>
  );
}

function SectionBlock({ title, items, total, accentColor }: {
  title: string;
  items: { label: string; amount: number }[];
  total: number;
  accentColor: string;
}) {
  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <div className="flex items-center gap-2.5 px-4 py-2.5 bg-muted/50">
        <div className={cn('w-1 h-4 rounded-full', accentColor)} />
        <span className="typo-text font-medium flex-1">{title}</span>
        <span className="typo-text font-semibold tabular-nums">{fmt(total)}</span>
      </div>
      <div className="px-4 py-2 space-y-1.5">
        {items.map((item) => (
          <div key={item.label} className="flex justify-between">
            <span className="typo-descriptor">{item.label}</span>
            <span className="typo-text tabular-nums">{fmt(item.amount)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
