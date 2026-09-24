import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Plus, RefreshCw } from 'lucide-react';
import { refCategories } from '@/services/references-data';
import { catalogPriceApi, type CatalogPriceItem } from '@/services/catalog-price';
import { useEffect, useState } from 'react';

function fmt(n: number) {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(n);
}

interface Props {
  categoryId: string;
  search: string;
}

export function PriceSection({ categoryId, search }: Props) {
  const category = refCategories.find((c) => c.id === categoryId);
  const [items, setItems] = useState<CatalogPriceItem[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => {
    let active = true;
    const load = async () => {
      setState('loading');
      for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
          const data = await catalogPriceApi.list(categoryId);
          if (active) { setItems(data); setState('ready'); }
          return;
        } catch {
          if (attempt < 3) {
            await new Promise(resolve => globalThis.setTimeout(resolve, 500 * (attempt + 1)));
          }
        }
      }
      if (active) setState('error');
    };
    void load();
    return () => { active = false; };
  }, [categoryId, retryKey]);
  const filtered = items.filter((item) => !search || item.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="typo-h2">{category?.label ?? 'Прайс'}</h2>
          <p className="typo-descriptor mt-0.5">Цены с НДС для клиента</p>
        </div>
        <Button size="sm" disabled><Plus size={15} /> Добавить позицию</Button>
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
          {state === 'loading' && <TableRow><TableCell colSpan={5} className="text-center py-8">Загрузка каталога…</TableCell></TableRow>}
          {state === 'error' && <TableRow><TableCell colSpan={5} className="text-center py-8 text-destructive">
            <div className="flex flex-col items-center gap-2">
              <span>Не удалось загрузить опубликованный каталог</span>
              <Button size="sm" variant="outline" onClick={() => setRetryKey(value => value + 1)}>
                <RefreshCw size={14} className="mr-1.5" /> Повторить загрузку
              </Button>
            </div>
          </TableCell></TableRow>}
          {state === 'ready' && filtered.map((item, idx) => (
            <TableRow key={item.id} className="cursor-pointer hover:bg-accent/50">
              <TableCell className="text-muted-foreground">{idx + 1}</TableCell>
              <TableCell className="font-medium max-w-md">{item.name}</TableCell>
              <TableCell>
                <Badge variant="secondary" className="font-normal">{item.unit}</Badge>
              </TableCell>
              <TableCell className="text-right font-medium">{fmt(item.price)}</TableCell>
              <TableCell className="text-muted-foreground text-sm max-w-[200px]">{item.vat_note}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {state === 'ready' && filtered.length === 0 && <p className="typo-descriptor text-center py-8">Нет опубликованных позиций</p>}
    </div>
  );
}
