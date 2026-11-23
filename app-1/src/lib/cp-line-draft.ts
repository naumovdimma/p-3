import { lineTotal, normalizePrice, normalizeQty, type CpLine } from '@/lib/cp-constructor';
import { normalizeCpSection, type CpSectionKey } from '@/lib/cp-sections';

/** Raw editor state: every number stays as typed text until the row is committed. */
export interface CpLineDraft {
  name: string;
  unit: string;
  price: string;
  qty: string;
  total: string;
  isMonthly: boolean;
  /** Раздел КП, в который попадёт позиция после сохранения. */
  section: CpSectionKey;
}

export type CpLineDraftPatch = Pick<CpLine, 'name' | 'unit' | 'price' | 'qty' | 'isMonthly' | 'section'>;

/** Numbers are shown without locale separators so they stay valid input values. */
export function formatDraftNumber(value: number): string {
  return String(Math.round(value * 100) / 100);
}

export function toLineDraft(line: CpLine): CpLineDraft {
  return {
    name: line.name,
    unit: line.unit,
    price: formatDraftNumber(normalizePrice(line.price)),
    qty: String(normalizeQty(line.qty)),
    total: formatDraftNumber(lineTotal(line)),
    isMonthly: line.isMonthly,
    section: normalizeCpSection(line.section),
  };
}

/** A new unit price recalculates the row sum. */
export function draftWithPrice(draft: CpLineDraft, price: string): CpLineDraft {
  return {
    ...draft,
    price,
    total: formatDraftNumber(normalizePrice(price) * normalizeQty(draft.qty)),
  };
}

/** A new quantity recalculates the row sum. */
export function draftWithQty(draft: CpLineDraft, qty: string): CpLineDraft {
  const count = Number(qty);
  const safeCount = Number.isFinite(count) && count > 0 ? count : 0;
  return { ...draft, qty, total: formatDraftNumber(normalizePrice(draft.price) * safeCount) };
}

/** Editing the sum keeps it as typed and recalculates the unit price. */
export function draftWithTotal(draft: CpLineDraft, total: string): CpLineDraft {
  return {
    ...draft,
    total,
    price: formatDraftNumber(normalizePrice(total) / normalizeQty(draft.qty)),
  };
}

export function draftToPatch(draft: CpLineDraft): CpLineDraftPatch {
  return {
    name: draft.name.trim(),
    unit: draft.unit.trim() || 'комплект',
    price: normalizePrice(draft.price),
    qty: normalizeQty(draft.qty),
    isMonthly: draft.isMonthly,
    section: draft.section,
  };
}
