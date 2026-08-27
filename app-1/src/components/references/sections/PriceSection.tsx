import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Plus } from 'lucide-react';
import { mockPriceItems, refCategories } from '@/services/references-data';

function fmt(n: number) {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(n);
}

interface Props {
  categoryId: string;
  search: string;
}

export function PriceSection({ categoryId, search }: Props) {
  const category = refCategories.find((c) => c.id === categoryId);
  const filtered = mockPriceItems.filter(
    (item) =>
      item.category === categoryId &&
      (!search || item.name.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="typo-h2">{category?.label ?? 'Прайс'}</h2>
          <p className="typo-descriptor mt-0.5">Цены с НДС для клиента</p>
        </div>
        <Button size="sm"><Plus size={15} /> Добавить позицию</Button>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8">№</TableHead>
            <TableHead>Наименование</TableHead>
            <TableHead>Ед. изм.</TableHead>
            <TableHead className="text-right">Цена, руб. с НДС</TableHead>
            <TableHead>Примечание</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.map((item, idx) => (
            <TableRow key={item.id} className="cursor-pointer hover:bg-accent/50">
              <TableCell className="text-muted-foreground">{idx + 1}</TableCell>
              <TableCell className="font-medium max-w-md">{item.name}</TableCell>
              <TableCell>
                <Badge variant="secondary" className="font-normal">{item.unit}</Badge>
              </TableCell>
              <TableCell className="text-right font-medium">{fmt(item.price)}</TableCell>
              <TableCell className="text-muted-foreground text-sm max-w-[200px]">{item.note}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {filtered.length === 0 && <p className="typo-descriptor text-center py-8">Нет результатов</p>}
    </div>
  );
}
