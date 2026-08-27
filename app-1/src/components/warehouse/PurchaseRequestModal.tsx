import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { mockPurchaseRequests } from '@/services/warehouse-data';
import { toast } from '@/hooks/use-toast';

interface Props {
  onClose: () => void;
}

export function PurchaseRequestModal({ onClose }: Props) {
  const handleCreate = () => {
    toast({ title: 'Запрос создан', description: 'Запрос на закупку отправлен снабженцу.' });
    onClose();
  };

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="typo-h2">Запросы на закупку</DialogTitle>
        </DialogHeader>

        <div className="space-y-2">
          {mockPurchaseRequests.map((r) => (
            <div key={r.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
              <div>
                <p className="typo-text font-medium">{r.productName}</p>
                <p className="typo-descriptor">{r.projectName} · {r.quantity} ед. · {r.date}</p>
              </div>
              <Badge
                variant={r.status === 'Новый' ? 'destructive' : r.status === 'В работе' ? 'default' : 'secondary'}
                className="font-normal text-xs"
              >
                {r.status}
              </Badge>
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Закрыть</Button>
          <Button onClick={handleCreate}>Новый запрос</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
