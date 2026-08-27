import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Sparkles } from 'lucide-react';
import { mockPayableBills } from '@/services/finance-data';
import { cn } from '@/lib/utils';

interface Props {
  onClose: () => void;
}

const priorityStyles: Record<string, string> = {
  high: 'bg-[hsl(var(--status-error-bg))] text-[hsl(var(--status-error))]',
  medium: 'bg-[hsl(var(--status-warning-bg))] text-[hsl(var(--status-warning))]',
  low: 'bg-muted text-muted-foreground',
};

const priorityLabels: Record<string, string> = {
  high: 'Срочно',
  medium: 'Средний',
  low: 'Низкий',
};

function fmt(n: number) {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(n);
}

export function PayableBillsModal({ onClose }: Props) {
  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col bg-white dark:bg-card">
        <DialogHeader>
          <DialogTitle className="typo-h2">Счета к оплате</DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-auto scrollbar-thin">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Поставщик</TableHead>
                <TableHead>Номер</TableHead>
                <TableHead className="text-right">Сумма</TableHead>
                <TableHead>Срок</TableHead>
                <TableHead>Проект</TableHead>
                <TableHead>Приоритет</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {mockPayableBills.map((b) => (
                <>
                  <TableRow key={b.id}>
                    <TableCell className="typo-text font-medium">{b.supplier}</TableCell>
                    <TableCell className="typo-descriptor font-mono">{b.invoiceNumber}</TableCell>
                    <TableCell className="text-right tabular-nums typo-text font-medium">{fmt(b.amount)}</TableCell>
                    <TableCell className="typo-descriptor">{b.dueDate}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-normal">{b.projectTag}</Badge>
                    </TableCell>
                    <TableCell>
                      <span className={cn('status-chip', priorityStyles[b.priority])}>
                        {priorityLabels[b.priority]}
                      </span>
                    </TableCell>
                  </TableRow>
                  {b.aiNote && (
                    <TableRow key={`${b.id}-ai`}>
                      <TableCell colSpan={6} className="pt-0 pb-3">
                        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-[hsl(var(--status-warning-bg))]">
                          <Sparkles size={14} className="text-[hsl(var(--status-warning))] shrink-0 mt-0.5" />
                          <span className="typo-descriptor">{b.aiNote}</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </>
              ))}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
