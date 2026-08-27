import { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { WarehouseSummary } from './WarehouseSummary';
import { ProductTable } from './ProductTable';
import { ProductCardModal } from './ProductCardModal';
import { IncomingGoodsModal } from './IncomingGoodsModal';
import { PurchaseRequestModal } from './PurchaseRequestModal';
import { InvoicesRegistry } from './InvoicesRegistry';
import { Button } from '@/components/ui/button';
import { Plus, ShoppingCart } from 'lucide-react';
import { mockProducts } from '@/services/warehouse-data';
import type { Product } from '@/types/warehouse';

export function WarehousePage() {
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [showIncoming, setShowIncoming] = useState(false);
  const [showPurchaseRequest, setShowPurchaseRequest] = useState(false);

  const totalValue = mockProducts.reduce((s, p) => s + p.totalQuantity * p.avgPrice, 0);
  const criticalCount = mockProducts.filter((p) => p.totalQuantity < p.minStock && p.totalQuantity > 0).length +
    mockProducts.filter((p) => p.totalQuantity === 0).length;
  const totalReserved = mockProducts.reduce((s, p) => s + p.reserved, 0);

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <Tabs defaultValue="stock" className="flex flex-col h-full overflow-hidden">
        <div className="px-6 pt-4 pb-2 shrink-0 flex items-center justify-between gap-4">
          <TabsList>
            <TabsTrigger value="stock">Центр управления запасами</TabsTrigger>
            <TabsTrigger value="invoices">Реестр счетов и закупок</TabsTrigger>
          </TabsList>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setShowIncoming(true)}>
              <Plus size={16} />
              Приход товара
            </Button>
            <Button size="sm" variant="outline" onClick={() => setShowPurchaseRequest(true)}>
              <ShoppingCart size={16} />
              Запрос на закупку
            </Button>
          </div>
        </div>

        <TabsContent value="stock" className="flex-1 overflow-auto scrollbar-thin px-6 pb-6 mt-0">
          <WarehouseSummary totalValue={totalValue} criticalCount={criticalCount} totalReserved={totalReserved} />
          <ProductTable products={mockProducts} onSelectProduct={setSelectedProduct} />
        </TabsContent>

        <TabsContent value="invoices" className="flex-1 overflow-auto scrollbar-thin px-6 pb-6 mt-0">
          <InvoicesRegistry />
        </TabsContent>
      </Tabs>

      {selectedProduct && (
        <ProductCardModal product={selectedProduct} onClose={() => setSelectedProduct(null)} />
      )}
      {showIncoming && <IncomingGoodsModal onClose={() => setShowIncoming(false)} />}
      {showPurchaseRequest && <PurchaseRequestModal onClose={() => setShowPurchaseRequest(false)} />}
    </div>
  );
}
