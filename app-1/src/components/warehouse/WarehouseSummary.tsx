import { Card, CardContent } from '@/components/ui/card';
import { DollarSign, AlertTriangle, Lock } from 'lucide-react';

interface Props {
  totalValue: number;
  criticalCount: number;
  totalReserved: number;
}

function formatCurrency(n: number) {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(n);
}

export function WarehouseSummary({ totalValue, criticalCount, totalReserved }: Props) {
  const cards = [
    {
      label: 'Общая стоимость остатков',
      value: formatCurrency(totalValue),
      icon: DollarSign,
      color: 'text-primary',
      bg: 'bg-primary/10',
    },
    {
      label: 'Критические позиции',
      value: String(criticalCount),
      icon: AlertTriangle,
      color: 'hsl(var(--status-error))',
      bg: 'bg-[hsl(var(--status-error-bg))]',
    },
    {
      label: 'В резерве',
      value: `${totalReserved} ед.`,
      icon: Lock,
      color: 'hsl(var(--status-info))',
      bg: 'bg-[hsl(var(--status-info-bg))]',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5 mt-2">
      {cards.map((c) => (
        <Card key={c.label} className="shadow-none">
          <CardContent className="flex items-center gap-4 p-4">
            <div className={`w-10 h-10 rounded-lg ${c.bg} flex items-center justify-center shrink-0`}>
              <c.icon size={20} style={{ color: typeof c.color === 'string' && c.color.startsWith('hsl') ? c.color : undefined }} className={typeof c.color === 'string' && !c.color.startsWith('hsl') ? c.color : ''} />
            </div>
            <div>
              <p className="typo-descriptor">{c.label}</p>
              <p className="typo-h2 mt-0.5">{c.value}</p>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
