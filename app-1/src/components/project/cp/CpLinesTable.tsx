import { useEffect, useState, type KeyboardEvent } from 'react';
import { Check, Loader2, MapPin, Minus, Package, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  groupLinesByScope,
  lineNeedsPriceUpdate,
  type CpLine,
  type CpLineView,
  type CpScope,
} from '@/lib/cp-constructor';
import {
  draftToPatch,
  draftWithPrice,
  draftWithQty,
  draftWithTotal,
  toLineDraft,
  type CpLineDraft,
} from '@/lib/cp-line-draft';
import type { CatalogPriceItem } from '@/services/catalog-price';

interface Props {
  lines: CpLine[];
  catalog: CatalogPriceItem[];
  scopes: CpScope[];
  /** Line the user just created; the table opens its editor once. */
  focusKey: string | null;
  onFocusHandled: () => void;
  savingKey: string | null;
  onQtyChange: (key: string, delta: number) => void;
  onRemove: (key: string) => void;
  onUpdate: (key: string, patch: Pick<CpLine, 'name' | 'unit' | 'price' | 'qty' | 'isMonthly'>) => void;
  onSaveToPrice: (line: CpLine) => void;
  onAddManual: () => void;
  formatPrice: (value: number) => string;
}

function LineStatus({ line, catalog }: { line: CpLine; catalog: CatalogPriceItem[] }) {
  const needsUpdate = lineNeedsPriceUpdate(line, catalog);
  if (!needsUpdate) return <Badge variant="outline" className="text-[10px] h-5">в прайсе</Badge>;
  return (
    <Badge variant="secondary" className="text-[10px] h-5">
      {line.priceId ? 'изменена' : 'своя'}
    </Badge>
  );
}

interface RowProps {
  line: CpLineView;
  catalog: CatalogPriceItem[];
  editing: boolean;
  draft: CpLineDraft | null;
  savingKey: string | null;
  formatPrice: (value: number) => string;
  onDraftChange: (draft: CpLineDraft) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onCommitEdit: () => void;
  onQtyChange: (key: string, delta: number) => void;
  onRemove: (key: string) => void;
  onSaveToPrice: (line: CpLine) => void;
}

/** A CP line that turns into the editor in place, without adding a second row. */
function LineRow({
  line,
  catalog,
  editing,
  draft,
  savingKey,
  formatPrice,
  onDraftChange,
  onStartEdit,
  onCancelEdit,
  onCommitEdit,
  onQtyChange,
  onRemove,
  onSaveToPrice,
}: RowProps) {
  const needsUpdate = lineNeedsPriceUpdate(line, catalog);
  /** Enter confirms the whole row, Escape drops the edits. */
  const handleEditorKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      onCommitEdit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onCancelEdit();
    }
  };

  return (
    <>
      <TableRow className={editing ? 'bg-muted/20' : undefined}>
        <TableCell className="py-2 px-3">
          {editing && draft ? (
            <Input
              autoFocus
              aria-label="Наименование"
              className="h-8 text-sm"
              value={draft.name}
              placeholder="Название позиции"
              onKeyDown={handleEditorKeyDown}
              onChange={(event) => onDraftChange({ ...draft, name: event.target.value })}
            />
          ) : (
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="typo-text text-sm">{line.name}</p>
                <p className="typo-descriptor text-xs">
                  {line.unit}{line.isMonthly ? ' · в месяц' : ''}
                </p>
              </div>
              <div className="shrink-0 pt-0.5">
                <LineStatus line={line} catalog={catalog} />
              </div>
            </div>
          )}
        </TableCell>
        <TableCell className="py-2 px-3">
          {editing && draft ? (
            <Input
              aria-label="Кол-во"
              className="mx-auto h-8 w-16 text-center font-mono text-xs"
              type="number"
              min={1}
              step={1}
              value={draft.qty}
              onKeyDown={handleEditorKeyDown}
              onChange={(event) => onDraftChange(draftWithQty(draft, event.target.value))}
            />
          ) : (
            <div className="flex items-center justify-center gap-1">
              <button
                type="button"
                aria-label={`Уменьшить количество «${line.name}»`}
                onClick={() => onQtyChange(line.key, -1)}
                className="p-0.5 rounded hover:bg-accent"
              >
                <Minus size={12} />
              </button>
              <span className="w-8 text-center font-mono text-sm">{line.qty}</span>
              <button
                type="button"
                aria-label={`Увеличить количество «${line.name}»`}
                onClick={() => onQtyChange(line.key, 1)}
                className="p-0.5 rounded hover:bg-accent"
              >
                <Plus size={12} />
              </button>
            </div>
          )}
        </TableCell>
        <TableCell className="py-2 px-3 text-right font-mono">
          {editing && draft ? (
            <Input
              aria-label="Цена за единицу, ₽"
              className="ml-auto h-8 w-28 text-right font-mono text-xs"
              type="number"
              min={0}
              step="0.01"
              value={draft.price}
              onKeyDown={handleEditorKeyDown}
              onChange={(event) => onDraftChange(draftWithPrice(draft, event.target.value))}
            />
          ) : (
            formatPrice(line.price)
          )}
        </TableCell>
        <TableCell className="py-2 px-3 text-right font-mono font-medium">
          {editing && draft ? (
            <Input
              aria-label="Сумма, ₽"
              className="ml-auto h-8 w-28 text-right font-mono text-xs"
              type="number"
              min={0}
              step="0.01"
              value={draft.total}
              onKeyDown={handleEditorKeyDown}
              onChange={(event) => onDraftChange(draftWithTotal(draft, event.target.value))}
            />
          ) : (
            formatPrice(line.total)
          )}
        </TableCell>
        <TableCell className="py-2 pr-2">
          {editing ? (
            <div className="flex items-center justify-end gap-0.5">
              <button
                type="button"
                aria-label="Сохранить изменения позиции"
                title="Готово"
                disabled={!draft?.name.trim()}
                onClick={onCommitEdit}
                className="p-1 rounded text-emerald-600 hover:bg-emerald-50 disabled:opacity-40"
              >
                <Check size={15} />
              </button>
              <button
                type="button"
                aria-label="Отменить изменения позиции"
                title="Отмена"
                onClick={onCancelEdit}
                className="p-1 rounded text-muted-foreground hover:bg-accent"
              >
                <X size={15} />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-end gap-0.5">
              {needsUpdate && (
                <button
                  type="button"
                  aria-label={`Сохранить «${line.name}» в прайс`}
                  title="Сохранить в прайс"
                  disabled={savingKey === line.key}
                  onClick={() => onSaveToPrice(line)}
                  className="p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground disabled:opacity-50"
                >
                  {savingKey === line.key ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                </button>
              )}
              <button
                type="button"
                aria-label={`Изменить «${line.name}»`}
                title="Изменить название, количество, цену или сумму"
                onClick={onStartEdit}
                className="p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground"
              >
                <Pencil size={13} />
              </button>
              <button
                type="button"
                aria-label={`Удалить «${line.name}»`}
                onClick={() => onRemove(line.key)}
                className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"
              >
                <Trash2 size={13} />
              </button>
            </div>
          )}
        </TableCell>
      </TableRow>
      {editing && draft && (
        <TableRow className="bg-muted/20 hover:bg-muted/20">
          <TableCell colSpan={5} className="px-3 pb-3 pt-0">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <label className="flex flex-col gap-0.5">
                <span className="typo-descriptor text-[10px] text-muted-foreground">Ед. изм.</span>
                <Input
                  aria-label="Ед. изм."
                  className="h-7 w-28 text-xs"
                  value={draft.unit}
                  placeholder="комплект"
                  onKeyDown={handleEditorKeyDown}
                  onChange={(event) => onDraftChange({ ...draft, unit: event.target.value })}
                />
              </label>
              <label className="flex items-center gap-1.5 pb-1 text-xs text-muted-foreground">
                <Switch
                  checked={draft.isMonthly}
                  onCheckedChange={(checked) => onDraftChange({ ...draft, isMonthly: checked })}
                />
                В месяц
              </label>
            </div>
            <p className="typo-descriptor text-muted-foreground mt-2">
              Сумма = количество × цена. Измените сумму — пересчитается цена за единицу.
            </p>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

/** Editable CP lines grouped by address with one-time and monthly sections. */
export function CpLinesTable({
  lines,
  catalog,
  scopes,
  focusKey,
  onFocusHandled,
  savingKey,
  onQtyChange,
  onRemove,
  onUpdate,
  onSaveToPrice,
  onAddManual,
  formatPrice,
}: Props) {
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draft, setDraft] = useState<CpLineDraft | null>(null);
  const grouped = groupLinesByScope(lines, scopes);

  const startEdit = (line: CpLine) => {
    setEditingKey(line.key);
    setDraft(toLineDraft(line));
  };

  const commitEdit = () => {
    if (!editingKey || !draft || !draft.name.trim()) return;
    onUpdate(editingKey, draftToPatch(draft));
    setEditingKey(null);
    setDraft(null);
  };

  const cancelEdit = () => {
    const current = lines.find((line) => line.key === editingKey);
    // A cancelled new position has nothing to keep: remove the empty row.
    if (current && !current.name.trim()) onRemove(current.key);
    setEditingKey(null);
    setDraft(null);
  };

  useEffect(() => {
    if (!focusKey) return;
    const line = lines.find((item) => item.key === focusKey);
    if (line) {
      setEditingKey(line.key);
      setDraft(toLineDraft(line));
    }
    onFocusHandled();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  const renderTable = (rows: CpLineView[], emptyLabel: string) => (
    <div className="rounded-md border border-border overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead className="py-2 px-3 typo-descriptor font-medium">Наименование</TableHead>
            <TableHead className="py-2 px-3 typo-descriptor font-medium w-24 text-center">Кол-во</TableHead>
            <TableHead className="py-2 px-3 typo-descriptor font-medium w-32 text-right">Цена</TableHead>
            <TableHead className="py-2 px-3 typo-descriptor font-medium w-32 text-right">Сумма</TableHead>
            <TableHead className="w-24" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="text-center typo-descriptor py-4">{emptyLabel}</TableCell>
            </TableRow>
          )}
          {rows.map((line) => (
            <LineRow
              key={line.key}
              line={line}
              catalog={catalog}
              editing={editingKey === line.key}
              draft={editingKey === line.key ? draft : null}
              savingKey={savingKey}
              formatPrice={formatPrice}
              onDraftChange={setDraft}
              onStartEdit={() => startEdit(line)}
              onCancelEdit={cancelEdit}
              onCommitEdit={commitEdit}
              onQtyChange={onQtyChange}
              onRemove={onRemove}
              onSaveToPrice={onSaveToPrice}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="typo-section-label">Позиции КП</h4>
        <Button size="sm" variant="outline" onClick={onAddManual} className="gap-1">
          <Plus size={14} /> Добавить свою позицию
        </Button>
      </div>

      {grouped.length === 0 ? (
        <div className="text-center py-6 rounded-lg border border-dashed border-border">
          <Package size={24} className="mx-auto text-muted-foreground mb-2" />
          <p className="typo-descriptor">Добавьте позиции из прайса выше или создайте свою</p>
        </div>
      ) : grouped.map((scope) => (
        <div key={scope.id} className="space-y-3 rounded-lg border border-border p-3">
          <div className="flex items-center gap-1.5 text-foreground">
            <MapPin size={13} className="text-muted-foreground" />
            <p className="typo-descriptor font-semibold text-foreground">{scope.label}</p>
          </div>

          {scope.oneTime.length > 0 && (
            <div className="space-y-1.5">
              <p className="typo-descriptor text-xs">Разовые работы и оборудование</p>
              {renderTable(scope.oneTime, 'Нет разовых позиций')}
            </div>
          )}
          {scope.monthly.length > 0 && (
            <div className="space-y-1.5">
              <p className="typo-descriptor text-xs">Ежемесячные услуги</p>
              {renderTable(scope.monthly, 'Нет ежемесячных позиций')}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-4 typo-descriptor">
            {scope.oneTime.length > 0 && (
              <span>Итого разовые: <span className="font-mono font-semibold text-foreground">{formatPrice(scope.oneTimeTotal)}</span></span>
            )}
            {scope.monthly.length > 0 && (
              <span>Итого ежемесячно: <span className="font-mono font-semibold text-foreground">{formatPrice(scope.monthlyTotal)}</span></span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
