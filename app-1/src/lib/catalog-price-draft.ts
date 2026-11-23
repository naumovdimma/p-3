import { normalizePrice } from '@/lib/cp-constructor';
import type { CatalogPriceItem, UpdateCatalogPricePayload } from '@/services/catalog-price';

/** Editable copy of one price position; numbers stay as typed text. */
export interface PriceItemDraft {
  name: string;
  unit: string;
  price: string;
  note: string;
  isMonthly: boolean;
}

const DEFAULT_UNIT = 'комплект';
export const PRICE_NOTE_LIMIT = 255;

export function toPriceItemDraft(item: CatalogPriceItem): PriceItemDraft {
  return {
    name: item.name,
    unit: item.unit,
    price: String(item.price ?? ''),
    note: item.vat_note ?? '',
    isMonthly: Boolean(item.is_monthly),
  };
}

/** Returns a user-facing problem, or null when the draft can be saved. */
export function validatePriceItemDraft(draft: PriceItemDraft): string | null {
  if (!draft.name.trim()) return 'Укажите наименование позиции';
  const price = Number(draft.price);
  if (!Number.isFinite(price) || price < 0) return 'Укажите корректную цену';
  if (draft.unit.trim().length > 50) return 'Единица измерения слишком длинная';
  if (draft.note.trim().length > PRICE_NOTE_LIMIT) return 'Примечание длиннее 255 символов';
  return null;
}

export function priceDraftToPayload(draft: PriceItemDraft): UpdateCatalogPricePayload {
  return {
    name: draft.name.trim(),
    unit: draft.unit.trim() || DEFAULT_UNIT,
    price: normalizePrice(draft.price),
    vat_note: draft.note.trim(),
    is_monthly: draft.isMonthly,
  };
}
