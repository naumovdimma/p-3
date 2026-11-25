import { useEffect, useState, type KeyboardEvent } from 'react';
import { Check, Loader2, Minus, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TableCell, TableRow } from '@/components/ui/table';
import { lineNeedsPriceUpdate, type CpLine, type CpLineView } from '@/lib/cp-constructor';
import { CP_SECTIONS, cpSectionTitle, normalizeCpSection } from '@/lib/cp-sections';
import { draftWithPrice, draftWithQty, draftWithTotal, type CpLineDraft } from '@/lib/cp-line-draft';
import type { CatalogPriceItem } from '@/services/catalog-price';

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
  sectionTitles: Record<string, string>;
  formatPrice: (value: number) => string;
  /** Дата периода этой строки (уже с учётом срока заказа). */
  periodDate?: string;
  onDraftChange: (draft: CpLineDraft) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onCommitEdit: () => void;
  onQtyChange: (key: string, delta: number) => void;
  onRemove: (key: string) => void;
  onSaveToPrice: (line: CpLine) => void;
  /** Меняет дату позиции или сразу нескольких позиций адреса. */
  onPeriodChange: (keys: string[], date: string) => void;
}

/** A CP line that turns into the editor in place, without adding a second row. */
export function LineRow({
  line,
  catalog,
  editing,
  draft,
  savingKey,
  sectionTitles,
  formatPrice,
  periodDate,
  onDraftChange,
  onStartEdit,
  onCancelEdit,
  onCommitEdit,
  onQtyChange,
  onRemove,
  onSaveToPrice,
  onPeriodChange,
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
              className="h-8 w-full text-sm"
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
        <TableCell className="py-2 px-2 align-middle">
          <Input
            type="date"
            aria-label={`Дата периода предоставления «${line.name}»`}
            title="Дата периода предоставления услуг"
            className="h-8 w-full min-w-[7.5rem] text-xs"
            min="2000-01-01"
            max="2100-12-31"
            value={periodDate ?? ''}
            onChange={(event) => onPeriodChange([line.key], event.target.value)}
          />
        </TableCell>
        <TableCell className="py-2 px-3">
          {editing && draft ? (
            <Input
              aria-label="Кол-во"
              className="h-8 w-full text-center font-mono text-xs"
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
              className="h-8 w-full text-right font-mono text-xs"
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
              className="h-8 w-full text-right font-mono text-xs"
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
          <TableCell colSpan={6} className="px-3 pb-3 pt-0">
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
                  aria-label="В месяц"
                  onCheckedChange={(checked) => onDraftChange({ ...draft, isMonthly: checked })}
                />
                В месяц
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="typo-descriptor text-[10px] text-muted-foreground">Раздел КП</span>
                <Select
                  value={draft.section}
                  onValueChange={(value) => onDraftChange({ ...draft, section: normalizeCpSection(value) })}
                >
                  <SelectTrigger className="h-7 w-60 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CP_SECTIONS.map((section) => (
                      <SelectItem key={section.key} value={section.key}>
                        {cpSectionTitle(section.key, sectionTitles)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            </div>
            <p className="typo-descriptor text-muted-foreground mt-2">
              Сумма = количество × цена. Раздел КП задаёт заголовок блока в таблице и в документах.
            </p>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

/** Section heading with a quick rename; the title is stored in the proposal. */
export function SectionHeading({ title, onRename }: { title: string; onRename: (title: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);

  useEffect(() => { setValue(title); }, [title]);

  const commit = () => {
    const next = value.trim();
    setEditing(false);
    if (next && next !== title) onRename(next);
    else setValue(title);
  };

  if (editing) {
    return (
      <Input
        autoFocus
        aria-label="Заголовок раздела КП"
        className="h-7 max-w-xs text-xs font-semibold"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            setValue(title);
            setEditing(false);
          }
        }}
      />
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <span className="typo-descriptor font-semibold text-foreground">{title}</span>
      <button
        type="button"
        aria-label={`Переименовать раздел «${title}»`}
        title="Переименовать раздел"
        onClick={() => { setValue(title); setEditing(true); }}
        className="p-0.5 rounded text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <Pencil size={11} />
      </button>
    </div>
  );
}
