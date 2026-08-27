import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { mockTopProfitable, mockLowMargin } from '@/services/finance-data';
import { cn } from '@/lib/utils';

import type { ProjectMargin } from '@/types/finance';

function fmtCurrency(n: number) {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(n);
}

function MarginList({ items, type }: { items: ProjectMargin[]; type: 'top' | 'low' }) {
  return (
    <div className="space-y-2">
      {items.map((p, i) => (
        <div key={p.id} className="flex items-center gap-3">
          <span className={cn(
            'w-6 h-6 rounded-full flex items-center justify-center shrink-0 typo-descriptor font-medium',
            type === 'top' ? 'bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success))]' : 'bg-[hsl(var(--status-error-bg))] text-[hsl(var(--status-error))]'
          )}>
            {i + 1}
          </span>
          <div className="flex-1 min-w-0">
            <p className="typo-text font-medium truncate">{p.name}</p>
            <p className="typo-descriptor">{fmtCurrency(p.revenue)}</p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {type === 'top'
              ? <TrendingUp size={14} className="text-[hsl(var(--status-success))]" />
              : <TrendingDown size={14} className="text-[hsl(var(--status-error))]" />
            }
            <span className={cn(
              'typo-text font-medium tabular-nums',
              type === 'top' ? 'text-[hsl(var(--status-success))]' : 'text-[hsl(var(--status-error))]'
            )}>
              {p.margin}%
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

export function MarginAnalysis() {
  return (
    <div className="space-y-3">
      <h2 className="typo-h2">Анализ маржинальности проектов</h2>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="typo-h3 flex items-center gap-2">
              <TrendingUp size={16} className="text-[hsl(var(--status-success))]" />
              Топ-5 прибыльных
            </CardTitle>
          </CardHeader>
          <CardContent>
            <MarginList items={mockTopProfitable} type="top" />
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="typo-h3 flex items-center gap-2">
              <TrendingDown size={16} className="text-[hsl(var(--status-error))]" />
              Топ-5 низкомаржинальных
            </CardTitle>
          </CardHeader>
          <CardContent>
            <MarginList items={mockLowMargin} type="low" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
