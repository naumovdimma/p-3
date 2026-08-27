import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { mockOpEx, mockBreakevenPoint, mockKPI } from '@/services/finance-data';
import { cn } from '@/lib/utils';


function fmtCurrency(n: number) {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(n);
}

function fmt(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}М`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}К`;
  return String(n);
}

export function OpExBreakdown() {
  const totalOpEx = mockOpEx.reduce((s, o) => s + o.amount, 0);
  // Simulated current month revenue for breakeven comparison
  const currentMonthRevenue = 1_600_000;
  const breakevenReached = currentMonthRevenue >= mockBreakevenPoint;
  const breakevenPercent = Math.min(100, Math.round((currentMonthRevenue / mockBreakevenPoint) * 100));

  return (
    <div className="space-y-3">
      <h2 className="typo-h2">Операционные расходы (OpEx)</h2>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* OpEx Pie */}
        <Card className="shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="typo-h3">Распределение затрат</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-6">
              <div className="h-[180px] w-[180px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={mockOpEx}
                      dataKey="amount"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      outerRadius={70}
                      innerRadius={40}
                      strokeWidth={2}
                      stroke="hsl(var(--card))"
                    >
                      {mockOpEx.map((item, i) => (
                        <Cell key={i} fill={item.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: number) => fmtCurrency(value)}
                      contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px', fontSize: '14px' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 flex-1">
                {mockOpEx.map((item) => (
                  <div key={item.category} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: item.color }} />
                      <span className="typo-descriptor truncate">{item.category}</span>
                    </div>
                    <span className="typo-text tabular-nums font-medium shrink-0">{fmtCurrency(item.amount)}</span>
                  </div>
                ))}
                <div className="border-t border-border pt-2 flex justify-between">
                  <span className="typo-text font-medium">Итого</span>
                  <span className="typo-text font-medium tabular-nums">{fmtCurrency(totalOpEx)}</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Breakeven */}
        <Card className="shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="typo-h3">Точка безубыточности</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col justify-center gap-4">
            <div>
              <p className="typo-descriptor">Нужно заработать в этом месяце</p>
              <p className="typo-h2 mt-1">{fmtCurrency(mockBreakevenPoint)}</p>
            </div>
            <div>
              <div className="flex justify-between mb-1.5">
                <span className="typo-descriptor">Прогресс</span>
                <span className={cn('typo-text font-medium', breakevenReached ? 'text-[hsl(var(--status-success))]' : 'text-[hsl(var(--status-warning))]')}>
                  {breakevenPercent}%
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-muted overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    breakevenReached ? 'bg-[hsl(var(--status-success))]' : 'bg-[hsl(var(--status-warning))]'
                  )}
                  style={{ width: `${breakevenPercent}%` }}
                />
              </div>
            </div>
            <div className="flex justify-between">
              <div>
                <p className="typo-descriptor">Заработано</p>
                <p className="typo-text font-medium tabular-nums">{fmtCurrency(currentMonthRevenue)}</p>
              </div>
              <div className="text-right">
                <p className="typo-descriptor">{breakevenReached ? 'Сверх нормы' : 'Осталось'}</p>
                <p className={cn('typo-text font-medium tabular-nums', breakevenReached ? 'text-[hsl(var(--status-success))]' : 'text-[hsl(var(--status-error))]')}>
                  {fmtCurrency(Math.abs(currentMonthRevenue - mockBreakevenPoint))}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
