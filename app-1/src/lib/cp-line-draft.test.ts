import { describe, expect, it } from 'vitest';
import {
  draftToPatch,
  draftWithPrice,
  draftWithQty,
  draftWithTotal,
  toLineDraft,
  type CpLineDraft,
} from '@/lib/cp-line-draft';

const baseDraft = (overrides: Partial<CpLineDraft> = {}): CpLineDraft => ({
  name: 'Монтаж камеры',
  unit: 'шт',
  price: '5000',
  qty: '2',
  total: '10000',
  isMonthly: false,
  section: 'other',
  ...overrides,
});

describe('CP line draft numbers', () => {
  it('recalculates the sum when the unit price changes', () => {
    const draft = draftWithPrice(baseDraft(), '7500');
    expect(draft.price).toBe('7500');
    expect(draft.total).toBe('15000');
  });

  it('recalculates the sum when the quantity changes', () => {
    const draft = draftWithQty(baseDraft(), '5');
    expect(draft.qty).toBe('5');
    expect(draft.total).toBe('25000');
  });

  it('recalculates the unit price when the sum is typed', () => {
    const draft = draftWithTotal(baseDraft(), '9000');
    expect(draft.total).toBe('9000');
    expect(draft.price).toBe('4500');
  });

  it('rounds the derived unit price to kopecks', () => {
    const draft = draftWithTotal(baseDraft({ qty: '3' }), '100');
    expect(draft.price).toBe('33.33');
  });

  it('keeps an empty quantity from producing a broken sum', () => {
    const draft = draftWithQty(baseDraft(), '');
    expect(draft.total).toBe('0');
  });
});

describe('CP line draft commit', () => {
  it('restores the original numbers from the row', () => {
    const draft = toLineDraft({
      key: 'cp-line-1',
      priceId: null,
      siteId: 'site-1',
      name: 'Аренда',
      unit: 'мес',
      price: 1200.5,
      qty: 3,
      isMonthly: true,
    });
    expect(draft).toEqual({
      name: 'Аренда',
      unit: 'мес',
      price: '1200.5',
      qty: '3',
      total: '3601.5',
      isMonthly: true,
      section: 'other',
    });
  });

  it('falls back to a whole set and a single item', () => {
    const patch = draftToPatch(baseDraft({ name: '  Монтаж  ', unit: '   ', qty: '0' }));
    expect(patch).toEqual({
      name: 'Монтаж',
      unit: 'комплект',
      price: 5000,
      qty: 1,
      isMonthly: false,
      section: 'other',
    });
  });
});
