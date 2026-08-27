import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { mockSubscriptions } from '@/services/finance-data';
import { cn } from '@/lib/utils';

const months = ['Сен', 'Окт', 'Ноя', 'Дек', 'Янв', 'Фев'];

const cellStyles: Record<string, string> = {
  paid: 'bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success))]',
  invoiced: 'bg-[hsl(var(--status-warning-bg))] text-[hsl(var(--status-warning))]',
  debt: 'bg-[hsl(var(--status-error-bg))] text-[hsl(var(--status-error))]',
};

const cellLabels: Record<string, string> = {
  paid: '✓',
  invoiced: '◎',
  debt: '✕',
};

export function SubscriptionCalendar() {
  // LTV calculation
  const avgMonthlyRevenue = 15_000;
  const avgLifetimeMonths = 24;
  const ltv = avgMonthlyRevenue * avgLifetimeMonths;

  return (
    <Card className="shadow-none">
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <CardTitle className="typo-h3">Абонентские платежи (ТО)</CardTitle>
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-sm bg-[hsl(var(--status-success-bg))] border border-[hsl(var(--status-success))]" />
              <span className="typo-descriptor">Оплачено</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-sm bg-[hsl(var(--status-warning-bg))] border border-[hsl(var(--status-warning))]" />
              <span className="typo-descriptor">Счёт выставлен</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-sm bg-[hsl(var(--status-error-bg))] border border-[hsl(var(--status-error))]" />
              <span className="typo-descriptor">Долг</span>
            </div>
          </div>
          <div className="pl-4 border-l border-border">
            <p className="typo-descriptor">Средний LTV объекта</p>
            <p className="typo-text font-medium">
              {new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(ltv)}
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left p-3 pl-6 typo-descriptor font-medium w-[200px]">Объект</th>
                {months.map((m) => (
                  <th key={m} className="text-center p-3 typo-descriptor font-medium w-[80px]">{m}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {mockSubscriptions.map((sub) => (
                <tr key={sub.objectId} className="border-b border-border last:border-0">
                  <td className="p-3 pl-6 typo-text font-medium">{sub.objectName}</td>
                  {months.map((m) => {
                    const status = sub.payments[m] || 'debt';
                    return (
                      <td key={m} className="p-3 text-center">
                        <span className={cn(
                          'inline-flex items-center justify-center w-8 h-8 rounded-lg font-medium',
                          cellStyles[status]
                        )}>
                          {cellLabels[status]}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
