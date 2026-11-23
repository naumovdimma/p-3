import type { KeyboardEvent } from 'react';
import { Check, Loader2, Pencil, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { TableCell, TableRow } from '@/components/ui/table';
import type { PriceItemDraft } from '@/lib/catalog-price-draft';
import type { CatalogPriceItem } from '@/services/catalog-price';

function formatMoney(value: number) {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(value);
}

function formatDate(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('ru-RU');
}

interface Props {
  item: CatalogPriceItem;
  index: number;
  /** The "Из КП" section adds a source column and keeps it read-only while editing. */
  showSource: boolean;
  editing: boolean;
  draft: PriceItemDraft | null;
  saving: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onCommitEdit: () => void;
  onDraftChange: (draft: PriceItemDraft) => void;
}

/** One price position that can be edited in place in the reference book. */
export function PriceItemRow({
  item,
  index,
  showSource,
  editing,
  draft,
  saving,
  onStartEdit,
  onCancelEdit,
  onCommitEdit,
  onDraftChange,
}: Props) {
  /** Enter confirms the position, Escape drops the edits. */
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      onCommitEdit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onCancelEdit();
    }
  };

  return (
    <TableRow className={editing ? 'bg-muted/30' : 'hover:bg-accent/50'}>
      <TableCell className="text-muted-foreground">{index + 1}</TableCell>
      <TableCell className="font-medium max-w-md">
        {editing && draft ? (
          <Input
            autoFocus
            aria-label="Наименование"
            className="h-8 text-sm"
            value={draft.name}
            placeholder="Название позиции"
            onChange={(event) => onDraftChange({ ...draft, name: event.target.value })}
            onKeyDown={handleKeyDown}
          />
        ) : (
          item.name
        )}
      </TableCell>
      <TableCell>
        {editing && draft ? (
          <Input
            aria-label="Ед. изм."
            className="h-8 w-24 text-sm"
            value={draft.unit}
            placeholder="шт"
            onChange={(event) => onDraftChange({ ...draft, unit: event.target.value })}
            onKeyDown={handleKeyDown}
          />
        ) : (
          <Badge variant="secondary" className="font-normal">{item.unit}</Badge>
        )}
      </TableCell>
      <TableCell className="text-right font-medium whitespace-nowrap">
        {editing && draft ? (
          <div className="flex flex-col items-end gap-1">
            <Input
              aria-label="Цена, руб."
              className="h-8 w-28 text-right font-medium"
              type="number"
              min={0}
              step="0.01"
              value={draft.price}
              onChange={(event) => onDraftChange({ ...draft, price: event.target.value })}
              onKeyDown={handleKeyDown}
            />
            <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Switch
                checked={draft.isMonthly}
                onCheckedChange={(checked) => onDraftChange({ ...draft, isMonthly: checked })}
              />
              ₽/мес
            </label>
          </div>
        ) : (
          <>
            {formatMoney(Number(item.price))}
            {item.is_monthly && <span className="typo-descriptor block text-xs">₽/мес</span>}
          </>
        )}
      </TableCell>
      {showSource && (
        <TableCell className="text-sm">
          <span className="block">{item.category === 'price-from-cp' ? 'Добавлена из КП' : 'Изменена из КП'}</span>
          <span className="typo-descriptor text-xs">{formatDate(item.cp_saved_at)}</span>
        </TableCell>
      )}
      <TableCell className="text-muted-foreground text-sm max-w-[220px]">
        {editing && draft ? (
          <Input
            aria-label="Примечание"
            className="h-8 text-sm"
            maxLength={255}
            value={draft.note}
            placeholder="Примечание"
            onChange={(event) => onDraftChange({ ...draft, note: event.target.value })}
            onKeyDown={handleKeyDown}
          />
        ) : (
          item.vat_note || '—'
        )}
      </TableCell>
      <TableCell className="py-2 pr-2">
        {editing ? (
          <div className="flex items-center justify-end gap-0.5">
            <button
              type="button"
              aria-label="Сохранить изменения позиции"
              title="Готово"
              disabled={saving}
              onClick={onCommitEdit}
              className="p-1 rounded text-emerald-600 hover:bg-emerald-50 disabled:opacity-40"
            >
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
            </button>
            <button
              type="button"
              aria-label="Отменить изменения позиции"
              title="Отмена"
              disabled={saving}
              onClick={onCancelEdit}
              className="p-1 rounded text-muted-foreground hover:bg-accent disabled:opacity-40"
            >
              <X size={15} />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-end">
            <button
              type="button"
              aria-label={`Изменить «${item.name}»`}
              title="Изменить позицию"
              onClick={onStartEdit}
              className="p-1 rounded text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <Pencil size={14} />
            </button>
          </div>
        )}
      </TableCell>
    </TableRow>
  );
}
