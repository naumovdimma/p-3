import { describe, expect, it } from 'vitest';
import {
  priceDraftToPayload,
  toPriceItemDraft,
  validatePriceItemDraft,
} from '@/lib/catalog-price-draft';
import type { CatalogPriceItem } from '@/services/catalog-price';

const item: CatalogPriceItem = {
  id: 12,
  code: 'CP-12',
  name: 'Блок акустического оповещения',
  category: 'price-from-cp',
  unit: 'комплект',
  price: 297500,
  vat_note: 'Срок поставки 40 дней',
  note: 'Срок поставки 40 дней',
  status: 'published',
  sort_order: 1,
  is_monthly: false,
  cp_saved_at: '2026-08-20 10:00:00',
};

describe('price item draft', () => {
  it('copies every editable field from the price position', () => {
    expect(toPriceItemDraft(item)).toEqual({
      name: 'Блок акустического оповещения',
      unit: 'комплект',
      price: '297500',
      note: 'Срок поставки 40 дней',
      isMonthly: false,
    });
  });

  it('treats a missing note and monthly flag as empty', () => {
    const draft = toPriceItemDraft({ ...item, vat_note: null, is_monthly: undefined });
    expect(draft.note).toBe('');
    expect(draft.isMonthly).toBe(false);
  });

  it('builds a trimmed payload with a normalized price', () => {
    expect(priceDraftToPayload({
      name: '  Комплект БАО  ',
      unit: '  ',
      price: '1200.555',
      note: '  новая цена  ',
      isMonthly: true,
    })).toEqual({
      name: 'Комплект БАО',
      unit: 'комплект',
      price: 1200.56,
      vat_note: 'новая цена',
      is_monthly: true,
    });
  });

  it('rejects a position without a name or with an invalid price', () => {
    expect(validatePriceItemDraft({ name: '   ', unit: 'шт', price: '10', note: '', isMonthly: false }))
      .toBe('Укажите наименование позиции');
    expect(validatePriceItemDraft({ name: 'Позиция', unit: 'шт', price: '-5', note: '', isMonthly: false }))
      .toBe('Укажите корректную цену');
    expect(validatePriceItemDraft({ name: 'Позиция', unit: 'шт', price: '10', note: 'x'.repeat(256), isMonthly: false }))
      .toBe('Примечание длиннее 255 символов');
    expect(validatePriceItemDraft({ name: 'Позиция', unit: 'шт', price: '10', note: '', isMonthly: false }))
      .toBeNull();
  });
});
