import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { mockDepartments } from '@/services/finance-data';
import { cn } from '@/lib/utils';


function fmt(n: number) {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(n);
}

const profitabilityStyles: Record<string, { label: string; class: string }> = {
  high: { label: 'Высокая', class: 'text-[hsl(var(--status-success))] bg-[hsl(var(--status-success-bg))]' },
  optimal: { label: 'Оптимальная', class: 'text-[hsl(var(--status-info))] bg-[hsl(var(--status-info-bg))]' },
  medium: { label: 'Средняя', class: 'text-[hsl(var(--status-warning))] bg-[hsl(var(--status-warning-bg))]' },
  stable: { label: 'Стабильная', class: 'text-primary bg-primary/10' },
};

export function DepartmentEfficiencyTable() {
  return (
    <div className="space-y-3">
      <h2 className="typo-h2">Эффективность отделов</h2>

      <Card className="shadow-none">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Отдел</TableHead>
                <TableHead className="text-center">Затраты (ФОТ + Расходы)</TableHead>
                <TableHead className="text-center">Выработка (KPI в деньгах)</TableHead>
                <TableHead className="text-center">Метрика</TableHead>
                <TableHead className="text-center">Рентабельность</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {mockDepartments.map((d) => {
                const p = profitabilityStyles[d.profitability];
                return (
                  <TableRow key={d.id}>
                    <TableCell className="typo-text font-medium">{d.name}</TableCell>
                    <TableCell className="text-center tabular-nums typo-text">{fmt(d.costs)}</TableCell>
                    <TableCell className="text-center tabular-nums typo-text font-medium">{fmt(d.output)}</TableCell>
                    <TableCell className="text-center typo-descriptor">{d.outputLabel}</TableCell>
                    <TableCell className="text-center">
                      <span className={cn('status-chip', p.class)}>{p.label}</span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
