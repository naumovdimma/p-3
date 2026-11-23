import { Fragment, useEffect, useState } from 'react';
import { MapPin, Package, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { groupLinesByScope, type CpLine, type CpLineView, type CpScope } from '@/lib/cp-constructor';
import { groupLinesBySection, normalizeCpSection, type CpSectionKey } from '@/lib/cp-sections';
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

  const renderRows = (rows: CpLineView[]) => rows.map((line) => (
    <LineRow
      key={line.key}
      line={line}
      catalog={catalog}
      editing={editingKey === line.key}
      draft={editingKey === line.key ? draft : null}
      savingKey={savingKey}
      sectionTitles={sectionTitles}
      formatPrice={formatPrice}
      onDraftChange={setDraft}
      onStartEdit={() => startEdit(line)}
      onCancelEdit={cancelEdit}
      onCommitEdit={commitEdit}
      onQtyChange={onQtyChange}
      onRemove={onRemove}
      onSaveToPrice={onSaveToPrice}
    />
  ));

  const renderTable = (rows: CpLineView[], emptyLabel: string) => (
    <div className="rounded-md border border-border overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead className="py-2 px-3 typo-descriptor font-medium">Наименование</TableHead>
            <TableHead className="py-2 px-3 typo-descriptor font-medium w-24 text-center">Кол-во</TableHead>
            <TableHead className="py-2 px-3 typo-descriptor font-medium w-36 text-right">Цена</TableHead>
            <TableHead className="py-2 px-3 typo-descriptor font-medium w-36 text-right">Сумма</TableHead>
            <TableHead className="w-20" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="text-center typo-descriptor py-4">{emptyLabel}</TableCell>
            </TableRow>
          )}
          {groupLinesBySection(rows, sectionTitles).map((group) => {
            const groupRows = rows.filter((line) => normalizeCpSection(line.section) === group.key);
            const groupTotal = group.oneTime.length > 0 ? group.oneTimeTotal : group.monthlyTotal;
            return (
              <Fragment key={group.key}>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableCell colSpan={5} className="py-1.5 px-3">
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
