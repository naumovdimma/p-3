import { Fragment, useEffect, useState } from 'react';
import { CalendarDays, MapPin, Package, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  groupLinesByScope,
  type CpLine,
  type CpLineView,
  type CpScope,
  type CpScopeSummary,
} from '@/lib/cp-constructor';
import { groupLinesBySection, normalizeCpSection, type CpSectionKey } from '@/lib/cp-sections';
import {
  resolvePeriodDate,
  sortRowsByPeriod,
} from '@/lib/cp-periods';
import { draftToPatch, toLineDraft, type CpLineDraft } from '@/lib/cp-line-draft';
import type { CatalogPriceItem } from '@/services/catalog-price';
import { LineRow, SectionHeading } from './CpLineRow';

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
  onUpdate: (
    key: string,
    patch: Pick<CpLine, 'name' | 'unit' | 'price' | 'qty' | 'isMonthly' | 'section'>,
  ) => void;
  onSaveToPrice: (line: CpLine) => void;
  onAddManual: () => void;
  /** Переименованные заголовки разделов КП (ключ раздела → заголовок). */
  sectionTitles: Record<string, string>;
  onRenameSection: (key: CpSectionKey, title: string) => void;
  formatPrice: (value: number) => string;
  /** Срок исполнения заказа: дата по умолчанию для позиций без своей даты. */
  periodFallbackDate?: string;
  /** Объединять одинаковые даты периода в одну ячейку. */
  mergePeriods: boolean;
  onMergePeriodsChange: (merge: boolean) => void;
  /** Меняет дату у выбранных позиций (одна строка, объединённая ячейка или адрес). */
  onPeriodChange: (keys: string[], date: string) => void;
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
  sectionTitles,
  onRenameSection,
  formatPrice,
  periodFallbackDate,
  mergePeriods,
  onMergePeriodsChange,
  onPeriodChange,
}: Props) {
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draft, setDraft] = useState<CpLineDraft | null>(null);
  /** Черновики «единой даты» по каждому адресу: применяются кнопкой. */
  const [scopeDates, setScopeDates] = useState<Record<string, string>>({});
  const grouped = groupLinesByScope(lines, scopes);

  const scopeLines = (scope: CpScopeSummary) => [...scope.oneTime, ...scope.monthly];
  const scopeDate = (scope: CpScopeSummary) => scopeDates[scope.id]
    ?? resolvePeriodDate(scopeLines(scope)[0], periodFallbackDate)
    ?? '';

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

  const renderRows = (rows: CpLineView[]) => {
    const ordered = mergePeriods ? sortRowsByPeriod(rows, periodFallbackDate) : rows;
    return ordered.map((line) => (
      <LineRow
        key={line.key}
        line={line}
        catalog={catalog}
        editing={editingKey === line.key}
        draft={editingKey === line.key ? draft : null}
        savingKey={savingKey}
        sectionTitles={sectionTitles}
        formatPrice={formatPrice}
        periodDate={resolvePeriodDate(line, periodFallbackDate)}
        onDraftChange={setDraft}
        onStartEdit={() => startEdit(line)}
        onCancelEdit={cancelEdit}
        onCommitEdit={commitEdit}
        onQtyChange={onQtyChange}
        onRemove={onRemove}
        onSaveToPrice={onSaveToPrice}
        onPeriodChange={onPeriodChange}
      />
    ));
  };

  const renderTable = (rows: CpLineView[], emptyLabel: string) => (
    <div className="rounded-md border border-border overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead className="py-2 px-3 typo-descriptor font-medium">Наименование</TableHead>
            <TableHead className="py-2 px-2 typo-descriptor font-medium w-36 text-center">Период предоставления</TableHead>
            <TableHead className="py-2 px-3 typo-descriptor font-medium w-24 text-center">Кол-во</TableHead>
            <TableHead className="py-2 px-3 typo-descriptor font-medium w-36 text-right">Цена</TableHead>
            <TableHead className="py-2 px-3 typo-descriptor font-medium w-36 text-right">Сумма</TableHead>
            <TableHead className="w-20" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="text-center typo-descriptor py-4">{emptyLabel}</TableCell>
            </TableRow>
          )}
          {groupLinesBySection(rows, sectionTitles).map((group) => {
            const groupRows = rows.filter((line) => normalizeCpSection(line.section) === group.key);
            const groupTotal = group.oneTime.length > 0 ? group.oneTimeTotal : group.monthlyTotal;
            return (
              <Fragment key={group.key}>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableCell colSpan={6} className="py-1.5 px-3">
                    <div className="flex items-center justify-between gap-2">
                      <SectionHeading
                        title={group.title}
                        onRename={(title) => onRenameSection(group.key, title)}
                      />
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {formatPrice(groupTotal)}
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
                {renderRows(groupRows)}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="typo-section-label">Позиции КП</h4>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 typo-descriptor text-xs">
            <Switch
              checked={mergePeriods}
              onCheckedChange={onMergePeriodsChange}
              aria-label="Объединять одинаковые даты периода"
            />
            Объединять одинаковые даты
          </label>
          <Button size="sm" variant="outline" onClick={onAddManual} className="gap-1">
            <Plus size={14} /> Добавить свою позицию
          </Button>
        </div>
      </div>
      {mergePeriods && (
        <p className="typo-descriptor text-xs">
          Позиции с одинаковой датой внутри одного адреса, раздела и типа услуг стоят рядом и
          печатаются одной объединённой ячейкой периода. Разные даты не суммируются.
        </p>
      )}

      {grouped.length === 0 ? (
        <div className="text-center py-6 rounded-lg border border-dashed border-border">
          <Package size={24} className="mx-auto text-muted-foreground mb-2" />
          <p className="typo-descriptor">Добавьте позиции из прайса выше или создайте свою</p>
        </div>
      ) : grouped.map((scope) => (
        <div key={scope.id} className="space-y-3 rounded-lg border border-border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-foreground">
              <MapPin size={13} className="text-muted-foreground" />
              <p className="typo-descriptor font-semibold text-foreground">{scope.label}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="typo-descriptor text-xs">Единая дата для адреса</span>
              <Input
                type="date"
                aria-label={`Единая дата периода для адреса «${scope.label}»`}
                className="h-7 w-36 text-xs"
                min="2000-01-01"
                max="2100-12-31"
                value={scopeDate(scope)}
                onChange={(event) => setScopeDates((prev) => ({ ...prev, [scope.id]: event.target.value }))}
              />
              <Button
                size="sm"
                variant="outline"
                className="h-7 gap-1 text-xs"
                disabled={!scopeDate(scope)}
                onClick={() => onPeriodChange(scopeLines(scope).map((line) => line.key), scopeDate(scope))}
              >
                <CalendarDays size={12} /> Применить ко всем
              </Button>
            </div>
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
