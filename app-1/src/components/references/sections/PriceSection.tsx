import { useEffect, useState } from 'react';
import { ClipboardList, Plus, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PriceItemRow } from '@/components/references/sections/PriceItemRow';
import { apiErrorMessage } from '@/lib/api-error';
import {
  priceDraftToPayload,
  toPriceItemDraft,
  validatePriceItemDraft,
  type PriceItemDraft,
} from '@/lib/catalog-price-draft';
import { refCategories } from '@/services/references-data';
import { catalogPriceApi, type CatalogPriceItem } from '@/services/catalog-price';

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
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<PriceItemDraft | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);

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
  const columnCount = isCpSection ? 7 : 6;

  const startEdit = (item: CatalogPriceItem) => {
    setEditingId(item.id);
    setDraft(toPriceItemDraft(item));
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(null);
  };

  const commitEdit = async () => {
    if (editingId === null || !draft) return;
    const problem = validatePriceItemDraft(draft);
    if (problem) {
      toast.error(problem);
      return;
    }
    setSavingId(editingId);
    try {
      const updated = await catalogPriceApi.update(editingId, priceDraftToPayload(draft));
      setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      toast.success('Позиция прайса обновлена');
      setEditingId(null);
      setDraft(null);
    } catch (error) {
      toast.error(`Не удалось сохранить позицию: ${apiErrorMessage(error)}`);
    } finally {
      setSavingId(null);
    }
  };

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
            <TableHead className="w-16 text-right"><span className="sr-only">Действия</span></TableHead>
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
            <PriceItemRow
              key={item.id}
              item={item}
              index={index}
              showSource={isCpSection}
              editing={editingId === item.id}
              draft={editingId === item.id ? draft : null}
              saving={savingId === item.id}
              onStartEdit={() => startEdit(item)}
              onCancelEdit={cancelEdit}
              onCommitEdit={() => void commitEdit()}
              onDraftChange={setDraft}
            />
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
