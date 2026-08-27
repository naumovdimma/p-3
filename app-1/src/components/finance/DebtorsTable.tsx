import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Send } from 'lucide-react';
import { mockDebtors } from '@/services/finance-data';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

function fmt(n: number) {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(n);
}

export function DebtorsTable() {
  const handleRemind = (client: string) => {
    toast({ title: 'Напоминание отправлено', description: `Претензия сформирована для ${client}` });
  };

  return (
    <Card className="shadow-none">
      <CardHeader className="pb-2">
        <CardTitle className="typo-h3">Дебиторская задолженность</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Объект</TableHead>
              <TableHead>Заказчик</TableHead>
              <TableHead className="text-right">Сумма долга</TableHead>
              <TableHead className="text-right">Просрочка</TableHead>
              <TableHead>Этап</TableHead>
              <TableHead className="w-[100px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {mockDebtors.map((d) => (
              <TableRow key={d.id}>
                <TableCell className="typo-text font-medium">{d.object}</TableCell>
                <TableCell className="typo-descriptor">{d.client}</TableCell>
                <TableCell className="text-right tabular-nums typo-text font-medium">{fmt(d.amount)}</TableCell>
                <TableCell className="text-right">
                  <span className={cn(
                    'typo-text font-medium tabular-nums',
                    d.overdueDays > 14 ? 'text-[hsl(var(--status-error))]' :
                    d.overdueDays > 0 ? 'text-[hsl(var(--status-warning))]' :
                    'text-[hsl(var(--status-success))]'
                  )}>
                    {d.overdueDays > 0 ? `${d.overdueDays} дн.` : 'В срок'}
                  </span>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="font-normal">{d.projectStage}</Badge>
                </TableCell>
                <TableCell>
                  {d.overdueDays > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 gap-1.5 text-primary hover:text-primary"
                      onClick={() => handleRemind(d.client)}
                    >
                      <Send size={14} />
                      Напомнить
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
