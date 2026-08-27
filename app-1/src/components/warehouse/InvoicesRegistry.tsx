import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { mockInvoices } from '@/services/warehouse-data';
import type { InvoiceStatus } from '@/types/warehouse';
import { cn } from '@/lib/utils';

const statusOrder: InvoiceStatus[] = ['Ждем счет', 'Счет получен', 'На оплате', 'Оплачен', 'Товар в пути', 'Принято на склад'];

const statusColor: Record<InvoiceStatus, string> = {
  'Ждем счет': 'bg-muted text-muted-foreground',
  'Счет получен': 'bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))]',
  'На оплате': 'bg-[hsl(var(--status-warning-bg))] text-[hsl(var(--status-warning))]',
  'Оплачен': 'bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success))]',
  'Товар в пути': 'bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))]',
  'Принято на склад': 'bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success))]',
};

export function InvoicesRegistry() {
  const sorted = [...mockInvoices].sort((a, b) => statusOrder.indexOf(a.status) - statusOrder.indexOf(b.status));

  return (
    <div className="mt-2">
      {/* Status pipeline */}
      <div className="flex items-center gap-1 mb-5 overflow-x-auto scrollbar-thin pb-1">
        {statusOrder.map((s, i) => {
          const count = mockInvoices.filter((inv) => inv.status === s).length;
          return (
            <div key={s} className="flex items-center gap-1">
              <div className={cn('status-chip text-xs whitespace-nowrap', statusColor[s])}>
                {s} <span className="ml-1 opacity-70">({count})</span>
              </div>
              {i < statusOrder.length - 1 && <span className="text-muted-foreground text-xs">→</span>}
            </div>
          );
        })}
      </div>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Поставщик</TableHead>
              <TableHead>Номер счета</TableHead>
              <TableHead>Дата</TableHead>
              <TableHead>Проект</TableHead>
              <TableHead className="text-right">Сумма</TableHead>
              <TableHead>Статус</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((inv) => (
              <TableRow key={inv.id} className="hover:bg-accent/50 transition-colors">
                <TableCell className="typo-text font-medium">{inv.supplier}</TableCell>
                <TableCell className="typo-descriptor font-mono">{inv.invoiceNumber}</TableCell>
                <TableCell className="typo-descriptor">{inv.date}</TableCell>
                <TableCell>
                  <Badge variant="outline" className="font-normal text-xs">{inv.projectTag}</Badge>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {inv.totalAmount > 0 ? `${new Intl.NumberFormat('ru-RU').format(inv.totalAmount)} ₽` : '—'}
                </TableCell>
                <TableCell>
                  <span className={cn('status-chip text-xs', statusColor[inv.status])}>
                    {inv.status}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
