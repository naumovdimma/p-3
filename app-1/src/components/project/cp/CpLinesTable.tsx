import { useEffect, useState } from 'react';
import { Check, Loader2, MapPin, Minus, Package, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  groupLinesByScope,
  lineNeedsPriceUpdate,
  normalizePrice,
  type CpLine,
  type CpLineView,
  type CpScope,
} from '@/lib/cp-constructor';
import type { CatalogPriceItem } from '@/services/catalog-price';

interface LineDraft {
  name: string;
  unit: string;
  price: string;
  isMonthly: boolean;
}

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
  onUpdate: (key: string, patch: Pick<CpLine, 'name' | 'unit' | 'price' | 'isMonthly'>) => void;
  onSaveToPrice: (line: CpLine) => void;
  onAddManual: () => void;
  formatPrice: (value: number) => string;
}

function toDraft(line: CpLine): LineDraft {
  return { name: line.name, unit: line.unit, price: String(line.price ?? ''), isMonthly: line.isMonthly };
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
  draft: LineDraft | null;
  savingKey: string | null;
  formatPrice: (value: number) => string;
  onDraftChange: (draft: LineDraft) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onCommitEdit: () => void;
  onQtyChange: (key: string, delta: number) => void;
  onRemove: (key: string) => void;
  onSaveToPrice: (line: CpLine) => void;
}

/** Display row plus an optional inline editor underneath it. */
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
  return (
    <>
      <TableRow>
        <TableCell className="py-2 px-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="typo-text text-sm">{line.name}</p>
              <p className="typo-descriptor text-xs">
                {formatPrice(line.price)} / {line.unit}{line.isMonthly ? ' · в месяц' : ''}
              </p>
            </div>
            <div className="shrink-0 pt-0.5">
              <LineStatus line={line} catalog={catalog} />
            </div>
          </div>
        </TableCell>
        <TableCell className="py-2 px-3">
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
        </TableCell>
        <TableCell className="py-2 px-3 text-right font-mono font-medium">{formatPrice(line.total)}</TableCell>
        <TableCell className="py-2 pr-2">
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
              title="Изменить название, единицу или цену"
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
        </TableCell>
      </TableRow>
      {editing && draft && (
        <TableRow className="bg-muted/20">
          <TableCell colSpan={4} className="p-3">
            <div className="space-y-2">
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_110px_130px]">
                <div className="space-y-1">
                  <Label className="typo-descriptor" htmlFor={`cp-name-${line.key}`}>Наименование</Label>
                  <Input
                    id={`cp-name-${line.key}`}
                    className="h-8 text-sm"
                    value={draft.name}
                    placeholder="Название позиции"
                    onChange={(event) => onDraftChange({ ...draft, name: event.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="typo-descriptor" htmlFor={`cp-unit-${line.key}`}>Ед. изм.</Label>
                  <Input
                    id={`cp-unit-${line.key}`}
                    className="h-8 text-sm"
                    value={draft.unit}
                    onChange={(event) => onDraftChange({ ...draft, unit: event.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="typo-descriptor" htmlFor={`cp-price-${line.key}`}>Цена, ₽</Label>
                  <Input
                    id={`cp-price-${line.key}`}
                    className="h-8 text-sm"
                    type="number"
                    min={0}
                    step="0.01"
                    value={draft.price}
                    onChange={(event) => onDraftChange({ ...draft, price: event.target.value })}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 typo-descriptor">
                  <Switch
                    checked={draft.isMonthly}
                    onCheckedChange={(checked) => onDraftChange({ ...draft, isMonthly: checked })}
                  />
                  Ежемесячная услуга
                </label>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="ghost" onClick={onCancelEdit} className="gap-1">
                    <X size={13} /> Отмена
                  </Button>
                  <Button size="sm" onClick={onCommitEdit} disabled={!draft.name.trim()} className="gap-1">
                    <Check size={13} /> Готово
                  </Button>
                </div>
              </div>
              <p className="typo-descriptor text-muted-foreground">
                Изменения сохраняются в КП. Чтобы попасть в общий прайс, нажмите «Сохранить в прайс».
              </p>
            </div>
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
  const [draft, setDraft] = useState<LineDraft | null>(null);
  const grouped = groupLinesByScope(lines, scopes);

  const startEdit = (line: CpLine) => {
    setEditingKey(line.key);
    setDraft(toDraft(line));
  };

  const commitEdit = () => {
    if (!editingKey || !draft || !draft.name.trim()) return;
    onUpdate(editingKey, {
      name: draft.name.trim(),
      unit: draft.unit.trim() || 'комплект',
      price: normalizePrice(draft.price),
      isMonthly: draft.isMonthly,
    });
    setEditingKey(null);
    setDraft(null);
  };

  useEffect(() => {
    if (!focusKey) return;
    const line = lines.find((item) => item.key === focusKey);
    if (line) {
      setEditingKey(line.key);
      setDraft(toDraft(line));
    }
    onFocusHandled();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  const renderTable = (rows: CpLineView[], emptyLabel: string) => (
    <div className="rounded-md border border-border overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead className="py-2 px-3 typo-descriptor font-medium">Наименование</TableHead>
            <TableHead className="py-2 px-3 typo-descriptor font-medium w-24 text-center">Кол-во</TableHead>
            <TableHead className="py-2 px-3 typo-descriptor font-medium text-right">Сумма</TableHead>
            <TableHead className="w-24" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={4} className="text-center typo-descriptor py-4">{emptyLabel}</TableCell>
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
              onCancelEdit={() => { setEditingKey(null); setDraft(null); }}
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
