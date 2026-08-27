import { useState } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search, Package } from 'lucide-react';
import { mockReserves } from '@/services/warehouse-data';
import type { Product, ProductCategory } from '@/types/warehouse';
import { cn } from '@/lib/utils';

interface Props {
  products: Product[];
  onSelectProduct: (p: Product) => void;
}

const statusStyles: Record<string, string> = {
  'В наличии': 'bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success))]',
  'Мало': 'bg-[hsl(var(--status-warning-bg))] text-[hsl(var(--status-warning))]',
  'Нет на складе': 'bg-[hsl(var(--status-error-bg))] text-[hsl(var(--status-error))]',
};

const categories: ProductCategory[] = ['АПС', 'Видео', 'СКУД', 'Кабель', 'Прочее'];

export function ProductTable({ products, onSelectProduct }: Props) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('all');

  const filtered = products.filter((p) => {
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase()) || p.sku.toLowerCase().includes(search.toLowerCase());
    const matchCat = catFilter === 'all' || p.category === catFilter;
    return matchSearch && matchCat;
  });

  return (
    <div>
      <div className="flex items-center gap-3 mb-3">
        <div className="relative flex-1 max-w-xs">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Поиск по названию или артикулу..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9"
          />
        </div>
        <Select value={catFilter} onValueChange={setCatFilter}>
          <SelectTrigger className="w-[140px] h-9">
            <SelectValue placeholder="Категория" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Все</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c} value={c}>{c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[280px]">Наименование</TableHead>
              <TableHead>Категория</TableHead>
              <TableHead>Артикул</TableHead>
              <TableHead className="text-right">Всего</TableHead>
              <TableHead className="text-right">Доступно</TableHead>
              <TableHead className="text-right">Резерв</TableHead>
              <TableHead className="text-right">Цена закупки</TableHead>
              <TableHead>Статус</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((p) => (
              <TableRow
                key={p.id}
                className="cursor-pointer hover:bg-accent/50 transition-colors"
                onClick={() => onSelectProduct(p)}
              >
                <TableCell>
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded bg-muted flex items-center justify-center shrink-0">
                      <Package size={16} className="text-muted-foreground" />
                    </div>
                    <span className="typo-text font-medium truncate">{p.name}</span>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant="secondary" className="font-normal">{p.category}</Badge>
                </TableCell>
                <TableCell className="typo-descriptor font-mono">{p.sku}</TableCell>
                <TableCell className="text-right tabular-nums">{p.totalQuantity}</TableCell>
                <TableCell className={cn('text-right tabular-nums', p.available === 0 && 'text-muted-foreground bg-muted/40')}>
                  {p.available}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {p.reserved > 0 ? (
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          className="underline decoration-dotted underline-offset-2 text-primary hover:text-primary/80 transition-colors"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {p.reserved}
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-64 p-3" align="end">
                        <p className="typo-text font-medium mb-2">Резервы</p>
                        {(mockReserves[p.id] || []).map((r) => (
                          <div key={r.projectId} className="flex justify-between items-center py-1.5 border-b last:border-0 border-border">
                            <span className="typo-descriptor">{r.projectName}</span>
                            <span className="typo-text font-medium">{r.quantity} ед.</span>
                          </div>
                        ))}
                        {!mockReserves[p.id] && <p className="typo-descriptor">Нет данных</p>}
                      </PopoverContent>
                    </Popover>
                  ) : (
                    <span className="text-muted-foreground">0</span>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {new Intl.NumberFormat('ru-RU').format(p.avgPrice)} ₽
                </TableCell>
                <TableCell>
                  <span className={cn('status-chip text-xs', statusStyles[p.status])}>
                    {p.status}
                  </span>
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 typo-descriptor">
                  Ничего не найдено
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
