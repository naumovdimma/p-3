import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Package, ArrowDownToLine, ArrowUpFromLine, X } from 'lucide-react';
import { mockMovements, mockReserves, mockSerials } from '@/services/warehouse-data';
import type { Product } from '@/types/warehouse';
import { cn } from '@/lib/utils';

interface Props {
  product: Product;
  onClose: () => void;
}

export function ProductCardModal({ product, onClose }: Props) {
  const reserves = mockReserves[product.id] || [];

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col bg-white dark:bg-card">
        <DialogHeader>
          <DialogTitle className="typo-h2">{product.name}</DialogTitle>
        </DialogHeader>

        {/* Top: image + info side by side */}
        <div className="flex gap-5 shrink-0">
          <div className="w-[140px] h-[140px] rounded-lg bg-muted flex items-center justify-center shrink-0">
            <Package size={48} className="text-muted-foreground/40" />
          </div>
          <div className="flex-1 grid grid-cols-2 gap-x-6 gap-y-2 content-start">
            <div>
              <p className="typo-descriptor">Артикул</p>
              <p className="typo-text font-mono">{product.sku}</p>
            </div>
            <div>
              <p className="typo-descriptor">Категория</p>
              <Badge variant="secondary" className="mt-0.5 font-normal">{product.category}</Badge>
            </div>
            <div>
              <p className="typo-descriptor">Цена (средн.)</p>
              <p className="typo-text font-medium">{new Intl.NumberFormat('ru-RU').format(product.avgPrice)} ₽</p>
            </div>
            {product.description && (
              <div className="col-span-2">
                <p className="typo-descriptor">Описание</p>
                <p className="typo-text mt-0.5">{product.description}</p>
              </div>
            )}
          </div>
        </div>

        {/* Bottom: tabs */}
        <Tabs defaultValue="history" className="flex flex-col flex-1 overflow-hidden min-h-0 mt-2">
          <TabsList className="w-full justify-start shrink-0">
            <TabsTrigger value="history">История</TabsTrigger>
            <TabsTrigger value="reserves">Резервы ({reserves.length})</TabsTrigger>
            <TabsTrigger value="serials">Серийные номера</TabsTrigger>
          </TabsList>

          <TabsContent value="history" className="flex-1 overflow-auto scrollbar-thin mt-3 space-y-2">
            {mockMovements.map((m) => (
              <div key={m.id} className="flex items-start gap-3 p-2.5 rounded-lg bg-muted/50">
                <div className={cn(
                  'w-7 h-7 rounded-md flex items-center justify-center shrink-0',
                  m.type === 'in' ? 'bg-[hsl(var(--status-success-bg))]' : 'bg-[hsl(var(--status-warning-bg))]'
                )}>
                  {m.type === 'in'
                    ? <ArrowDownToLine size={14} style={{ color: 'hsl(var(--status-success))' }} />
                    : <ArrowUpFromLine size={14} style={{ color: 'hsl(var(--status-warning))' }} />
                  }
                </div>
                <div className="flex-1 min-w-0">
                  <p className="typo-text font-medium">{m.note}</p>
                  <p className="typo-descriptor">{m.user} · {m.date} · {m.type === 'in' ? '+' : '−'}{m.quantity} ед.</p>
                </div>
              </div>
            ))}
          </TabsContent>

          <TabsContent value="reserves" className="flex-1 overflow-auto scrollbar-thin mt-3 space-y-2">
            {reserves.length === 0 && <p className="typo-descriptor text-center py-6">Нет активных резервов</p>}
            {reserves.map((r) => (
              <div key={r.projectId} className="flex items-center justify-between p-2.5 rounded-lg bg-muted/50">
                <div>
                  <p className="typo-text font-medium">{r.projectName}</p>
                  <p className="typo-descriptor">{r.quantity} ед. · с {r.date}</p>
                </div>
                <Button variant="ghost" size="sm" className="text-xs h-7 text-destructive hover:text-destructive">
                  <X size={12} />
                  Снять
                </Button>
              </div>
            ))}
          </TabsContent>

          <TabsContent value="serials" className="flex-1 overflow-auto scrollbar-thin mt-3 space-y-1">
            {mockSerials.map((s) => (
              <div key={s.sn} className="flex items-center justify-between p-2 rounded-lg bg-muted/50">
                <span className="typo-text font-mono">{s.sn}</span>
                <Badge
                  variant={s.status === 'На складе' ? 'secondary' : s.status === 'В резерве' ? 'default' : 'outline'}
                  className="text-xs font-normal"
                >
                  {s.status}
                </Badge>
              </div>
            ))}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
