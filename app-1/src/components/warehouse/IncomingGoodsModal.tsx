import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Sparkles, Upload } from 'lucide-react';
import { mockSuppliers } from '@/services/warehouse-data';
import { toast } from '@/hooks/use-toast';

interface Props {
  onClose: () => void;
}

export function IncomingGoodsModal({ onClose }: Props) {
  const [supplier, setSupplier] = useState('');
  const [invoiceNum, setInvoiceNum] = useState('');
  const [serials, setSerials] = useState('');

  const handleSubmit = () => {
    toast({ title: 'Приход оформлен', description: 'Товары успешно оприходованы на склад.' });
    onClose();
  };

  const handleAiScan = () => {
    toast({ title: 'AI-распознавание', description: 'Загрузите PDF-накладную для автоматического заполнения.' });
  };

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="typo-h2">Приход товара</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Поставщик</Label>
            <Select value={supplier} onValueChange={setSupplier}>
              <SelectTrigger>
                <SelectValue placeholder="Выберите поставщика" />
              </SelectTrigger>
              <SelectContent>
                {mockSuppliers.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Номер счета / накладной</Label>
            <Input value={invoiceNum} onChange={(e) => setInvoiceNum(e.target.value)} placeholder="СЧ-2026-..." />
          </div>

          <div className="p-4 rounded-lg border border-dashed border-border bg-muted/30 text-center space-y-2">
            <Button variant="outline" size="sm" onClick={handleAiScan}>
              <Sparkles size={16} className="text-primary" />
              Загрузить накладную (AI)
            </Button>
            <p className="typo-descriptor">AI распознает PDF и заполнит товары автоматически</p>
          </div>

          <div className="space-y-1.5">
            <Label>Серийные номера</Label>
            <Textarea
              value={serials}
              onChange={(e) => setSerials(e.target.value)}
              placeholder="Введите серийные номера, каждый с новой строки..."
              rows={4}
            />
            <p className="typo-descriptor">Каждый серийный номер с новой строки</p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Отмена</Button>
          <Button onClick={handleSubmit}>Подтвердить приход</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
