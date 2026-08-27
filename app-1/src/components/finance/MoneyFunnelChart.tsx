import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { mockFunnel } from '@/services/finance-data';

const stageColors = [
  'hsl(var(--status-info))',
  'hsl(var(--status-warning))',
  'hsl(var(--primary))',
  'hsl(var(--status-success))',
  'hsl(var(--muted-foreground))',
];

function fmt(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}М`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}К`;
  return String(n);
}

export function MoneyFunnelChart() {
  return (
    <Card className="shadow-none">
      <CardHeader className="pb-2">
        <CardTitle className="typo-h3">Воронка денег по этапам CRM</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={mockFunnel} layout="vertical" barSize={28}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
              <XAxis
                type="number"
                tickFormatter={fmt}
                tick={{ fontSize: 14, fill: 'hsl(var(--muted-foreground))' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="stage"
                tick={{ fontSize: 14, fill: 'hsl(var(--foreground))' }}
                axisLine={false}
                tickLine={false}
                width={90}
              />
              <Tooltip
                formatter={(value: number) =>
                  new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(value)
                }
                contentStyle={{
                  background: 'hsl(var(--card))',
                  border: '1px solid hsl(var(--border))',
                  borderRadius: '8px',
                  fontSize: '14px',
                }}
              />
              <Bar dataKey="amount" radius={[0, 6, 6, 0]}>
                {mockFunnel.map((_, i) => (
                  <Cell key={i} fill={stageColors[i % stageColors.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
