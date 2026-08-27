import { Card, CardContent } from '@/components/ui/card';
import { TrendingUp, AlertTriangle, Banknote, Percent } from 'lucide-react';
import { mockKPI } from '@/services/finance-data';
import { cn } from '@/lib/utils';

function fmt(n: number) {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(n);
}

export function FinanceKPICards() {
  const kpi = mockKPI;

  const cards = [
    {
      label: 'Выручка (прогноз)',
      value: fmt(kpi.revenueForcast),
      icon: TrendingUp,
      iconColor: 'text-primary',
      bg: 'bg-primary/10',
    },
    {
      label: 'Дебиторка',
      value: fmt(kpi.accountsReceivable),
      icon: AlertTriangle,
      iconColor: kpi.receivableGrowing ? 'text-[hsl(var(--status-error))]' : 'text-muted-foreground',
      bg: kpi.receivableGrowing ? 'bg-[hsl(var(--status-error-bg))]' : 'bg-muted',
    },
    {
      label: 'Деньги на счетах',
      value: fmt(kpi.freeCash),
      icon: Banknote,
      iconColor: 'text-[hsl(var(--status-success))]',
      bg: 'bg-[hsl(var(--status-success-bg))]',
    },
    {
      label: 'Рентабельность',
      value: `${kpi.netMargin}%`,
      icon: Percent,
      iconColor: 'text-[hsl(var(--status-info))]',
      bg: 'bg-[hsl(var(--status-info-bg))]',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((c) => (
        <Card
          key={c.label}
          className="shadow-none"
        >
          <CardContent className="flex items-center gap-4 p-5">
            <div className={cn('w-11 h-11 rounded-xl flex items-center justify-center shrink-0', c.bg)}>
              <c.icon size={22} className={c.iconColor} />
            </div>
            <div className="min-w-0">
              <p className="typo-descriptor">{c.label}</p>
              <p className="typo-h2 mt-0.5 truncate">{c.value}</p>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
