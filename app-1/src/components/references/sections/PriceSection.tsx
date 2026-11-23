import { useEffect, useState } from 'react';
import { ClipboardList, Plus, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { refCategories } from '@/services/references-data';
import { catalogPriceApi, type CatalogPriceItem } from '@/services/catalog-price';

function fmt(n: number) {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(n);
}

function formatDate(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('ru-RU');
}

interface Props {
  categoryId: string;
  search: string;
}

/** Section for one price category; `price-from-cp` lists positions saved from the CP constructor. */
export function PriceSection({ categoryId, search }: Props) {
  const category = refCategories.find((item) => item.id === categoryId);
  const isCpSection = categoryId === 'price-from-cp';
  const [items, setItems] = useState<CatalogPriceItem[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setState('loading');
      for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
          const data = await catalogPriceApi.list(isCpSection ? { origin: 'cp' } : { category: categoryId });
          if (active) { setItems(data); setState('ready'); }
          return;
        } catch {
          if (attempt < 3) {
            await new Promise((resolve) => globalThis.setTimeout(resolve, 500 * (attempt + 1)));
          }
        }
      }
      if (active) setState('error');
    };
    void load();
    return () => { active = false; };
  }, [categoryId, isCpSection, retryKey]);

  const filtered = items.filter((item) => !search || item.name.toLowerCase().includes(search.toLowerCase()));
  const columnCount = isCpSection ? 6 : 5;

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3">
        <div>
          <h2 className="typo-h2">{category?.label ?? 'Прайс'}</h2>
          <p className="typo-descriptor mt-0.5">
            {isCpSection
              ? 'Позиции, добавленные или изменённые в конструкторе КП'
              : 'Цены с НДС для клиента'}
          </p>
        </div>
        {isCpSection ? (
          <Badge variant="outline" className="gap-1.5 shrink-0">
            <ClipboardList size={13} /> Из конструктора КП
          </Badge>
        ) : (
          <Button size="sm" disabled><Plus size={15} /> Добавить позицию</Button>
        )}
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8">№</TableHead>
            <TableHead>Наименование</TableHead>
            <TableHead>Ед. изм.</TableHead>
            <TableHead className="text-right">Цена, руб. с НДС</TableHead>
            {isCpSection && <TableHead>Источник</TableHead>}
            <TableHead>Примечание</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {state === 'loading' && (
            <TableRow><TableCell colSpan={columnCount} className="text-center py-8">Загрузка каталога…</TableCell></TableRow>
          )}
          {state === 'error' && (
            <TableRow><TableCell colSpan={columnCount} className="text-center py-8 text-destructive">
              <div className="flex flex-col items-center gap-2">
                <span>Не удалось загрузить опубликованный каталог</span>
                <Button size="sm" variant="outline" onClick={() => setRetryKey((value) => value + 1)}>
                  <RefreshCw size={14} className="mr-1.5" /> Повторить загрузку
                </Button>
              </div>
            </TableCell></TableRow>
          )}
          {state === 'ready' && filtered.map((item, index) => (
            <TableRow key={item.id} className="hover:bg-accent/50">
              <TableCell className="text-muted-foreground">{index + 1}</TableCell>
              <TableCell className="font-medium max-w-md">{item.name}</TableCell>
              <TableCell>
                <Badge variant="secondary" className="font-normal">{item.unit}</Badge>
              </TableCell>
              <TableCell className="text-right font-medium whitespace-nowrap">
                {fmt(Number(item.price))}
                {item.is_monthly && <span className="typo-descriptor block text-xs">₽/мес</span>}
              </TableCell>
              {isCpSection && (
                <TableCell className="text-sm">
                  <span className="block">{item.category === 'price-from-cp' ? 'Добавлена из КП' : 'Изменена из КП'}</span>
                  <span className="typo-descriptor text-xs">{formatDate(item.cp_saved_at)}</span>
                </TableCell>
              )}
              <TableCell className="text-muted-foreground text-sm max-w-[200px]">{item.vat_note}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {state === 'ready' && filtered.length === 0 && (
        <p className="typo-descriptor text-center py-8">
          {isCpSection
            ? 'Пока пусто. Добавьте свою позицию в конструкторе КП или измените позицию из прайса и нажмите «Сохранить в прайс».'
            : 'Нет опубликованных позиций'}
        </p>
      )}
    </div>
  );
}
