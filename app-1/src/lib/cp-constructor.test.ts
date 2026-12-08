import { describe, expect, it } from 'vitest';
import type { CatalogPriceItem } from '@/services/catalog-price';
import type { CPVersionItem } from '@/types/project';
import {
  COMMON_SCOPE,
  applyPriceAdjustments,
  cpTotalRows,
  createManualLine,
  enrichLines,
  groupLinesByScope,
  isLineValid,
  isMonthlyItem,
  lineFromCatalogItem,
  lineNeedsPriceUpdate,
  restoreLinesFromVersion,
  summarizeLines,
  versionItemsFromLines,
} from './cp-constructor';

function catalogItem(overrides: Partial<CatalogPriceItem> = {}): CatalogPriceItem {
  return {
    id: 1,
    code: 'eq-1',
    name: 'РСПИ ПАК',
    category: 'price-equipment',
    unit: 'комплект',
    price: 100000,
    note: '',
    status: 'published',
    sort_order: 1,
    is_monthly: false,
    cp_saved_at: null,
    ...overrides,
  };
}

const scopes = [
  { id: 'site-1', label: 'Адрес 1', address: 'Москва, ул. 1' },
  { id: 'site-2', label: 'Адрес 2', address: 'Москва, ул. 2' },
];

describe('isMonthlyItem', () => {
  it('prefers the API flag over the category', () => {
    expect(isMonthlyItem(catalogItem({ category: 'price-equipment', is_monthly: true }))).toBe(true);
    expect(isMonthlyItem(catalogItem({ category: 'price-maintenance', is_monthly: false }))).toBe(false);
  });

  it('falls back to the legacy monthly categories', () => {
    const legacy = { ...catalogItem({ category: 'price-channels' }), is_monthly: undefined };
    expect(isMonthlyItem(legacy)).toBe(true);
  });
});

describe('editable lines', () => {
  it('copies a catalog position into a line', () => {
    const line = lineFromCatalogItem(catalogItem({ price: 1234.567 }), 'site-1', 2, 'line-1');
    expect(line).toEqual({
      key: 'line-1',
      priceId: '1',
      siteId: 'site-1',
      name: 'РСПИ ПАК',
      unit: 'комплект',
      price: 1234.57,
      qty: 2,
      isMonthly: false,
      section: 'other',
    });
  });

  it('starts a manual position without a catalog link', () => {
    const line = createManualLine('site-2', true, 'line-2');
    expect(line).toMatchObject({ priceId: null, siteId: 'site-2', qty: 1, price: 0, isMonthly: true, unit: 'комплект' });
    expect(isLineValid(line)).toBe(false);
  });

  it('detects changes against the catalog row', () => {
    const item = catalogItem();
    const line = lineFromCatalogItem(item, 'site-1');
    expect(lineNeedsPriceUpdate(line, [item])).toBe(false);
    expect(lineNeedsPriceUpdate({ ...line, price: 90000 }, [item])).toBe(true);
    expect(lineNeedsPriceUpdate({ ...line, name: 'РСПИ ПАК с монтажом' }, [item])).toBe(true);
    expect(lineNeedsPriceUpdate({ ...line, unit: 'шт' }, [item])).toBe(true);
    expect(lineNeedsPriceUpdate(createManualLine('site-1'), [item])).toBe(true);
    expect(lineNeedsPriceUpdate(line, [])).toBe(true);
  });

  it('validates only named positions', () => {
    expect(isLineValid(lineFromCatalogItem(catalogItem(), 'site-1'))).toBe(true);
    expect(isLineValid({ ...createManualLine('site-1'), name: '   ' })).toBe(false);
    expect(isLineValid({ ...createManualLine('site-1'), name: 'Своя позиция' })).toBe(true);
  });
});

describe('totals', () => {
  const lines = [
    lineFromCatalogItem(catalogItem({ id: 1, price: 100 }), 'site-1', 2),
    lineFromCatalogItem(catalogItem({ id: 2, category: 'price-maintenance', is_monthly: true, price: 50 }), 'site-1', 1),
    { ...createManualLine('site-2'), name: 'Своя позиция', price: 1000, qty: 3 },
  ];

  it('splits one-time and monthly amounts', () => {
    expect(summarizeLines(lines)).toEqual({ baseOneTime: 3200, baseMonthly: 50, oneTimeCount: 2, monthlyCount: 1 });
  });

  it('groups by address', () => {
    const grouped = groupLinesByScope(lines, scopes);
    expect(grouped).toHaveLength(2);
    expect(grouped[0]).toMatchObject({ id: 'site-1', oneTimeTotal: 200, monthlyTotal: 50 });
    expect(grouped[1]).toMatchObject({ id: 'site-2', oneTimeTotal: 3000, monthlyTotal: 0 });
  });

  it('applies markup, discount and the manual override', () => {
    expect(applyPriceAdjustments(1000, { increasePercent: 10, discountPercent: 10 })).toBe(990);
    expect(applyPriceAdjustments(1000, { override: 777, discountPercent: 10 })).toBe(777);
    expect(applyPriceAdjustments(1000, { override: 0 })).toBe(0);
    expect(applyPriceAdjustments(1000, { override: 777.15 })).toBe(777.15);
    expect(applyPriceAdjustments(1000.15)).toBe(1000.15);
  });

  it('shows a lower or higher total as a signed adjustment down to the kopeck', () => {
    expect(cpTotalRows(1000.15, 777.12, 'Итого разово')).toEqual([
      { label: 'Сумма позиций (разово)', amount: 1000.15, isFinal: false },
      { label: 'Скидка (разово)', amount: -223.03, isFinal: false },
      { label: 'Итого разово (с учётом скидки)', amount: 777.12, isFinal: true },
    ]);
    expect(cpTotalRows(1000, 1100, 'Итого ежемесячно', true)[1]).toEqual({
      label: 'Наценка (ежемесячно)', amount: 100, isFinal: false,
    });
    expect(cpTotalRows(1000, 1000, 'Итого разово')).toEqual([
      { label: 'Итого разово', amount: 1000, isFinal: true },
    ]);
  });
});

describe('saved versions', () => {
  it('stores the effective name, unit, quantity and price of every line', () => {
    const edited = { ...lineFromCatalogItem(catalogItem(), 'site-1'), name: 'РСПИ с доработкой', price: 110000 };
    const manual = { ...createManualLine('site-2', true), name: 'Своя услуга', price: 5000, qty: 2 };
    expect(versionItemsFromLines([edited, manual])).toEqual<CPVersionItem[]>([
      { priceId: '1', siteId: 'site-1', name: 'РСПИ с доработкой', unit: 'комплект', qty: 1, price: 110000, is_monthly: false, section: 'other' },
      { priceId: undefined, siteId: 'site-2', name: 'Своя услуга', unit: 'комплект', qty: 2, price: 5000, is_monthly: true, section: 'other' },
    ]);
  });

  it('restores edited and own positions from the snapshot instead of losing them', () => {
    const saved: CPVersionItem[] = [
      { priceId: '1', siteId: 'site-1', name: 'РСПИ с доработкой', unit: 'комплект', qty: 2, price: 110000, is_monthly: false },
      { siteId: 'site-2', name: 'Своя услуга', unit: 'услуга', qty: 1, price: 5000, is_monthly: true },
    ];
    const result = restoreLinesFromVersion(saved, {
      catalog: [catalogItem()],
      scopes,
      fallbackSiteId: 'legacy',
    });
    expect(result.skipped).toBe(0);
    expect(result.detached).toBe(1);
    expect(result.lines).toHaveLength(2);
    expect(result.lines[0]).toMatchObject({ priceId: '1', name: 'РСПИ с доработкой', price: 110000, qty: 2, siteId: 'site-1' });
    expect(result.lines[1]).toMatchObject({ priceId: null, name: 'Своя услуга', price: 5000, isMonthly: true, siteId: 'site-2' });
  });

  it('resolves legacy snapshots without a scope id by address or project shape', () => {
    const saved = [
      { name: 'РСПИ ПАК', unit: 'комплект', qty: 1, price: 100000, is_monthly: false, address: 'Москва, ул. 2' },
    ] as Array<CPVersionItem & { address?: string }>;
    expect(restoreLinesFromVersion(saved, { catalog: [catalogItem()], scopes, fallbackSiteId: 'legacy' }).lines[0].siteId)
      .toBe('site-2');
    expect(restoreLinesFromVersion(saved, { catalog: [], scopes: [], fallbackSiteId: 'legacy-project' }).lines[0].siteId)
      .toBe('legacy-project');
    expect(restoreLinesFromVersion(
      [{ ...saved[0], address: undefined }],
      { catalog: [], scopes, fallbackSiteId: 'legacy' },
    ).lines[0].siteId).toBe(COMMON_SCOPE);
  });

  it('keeps a monthly period and price when the catalog row disappeared', () => {
    const saved: CPVersionItem[] = [
      { priceId: '99', siteId: 'site-1', name: 'Архивная услуга', unit: 'услуга', qty: 3, price: 2500, is_monthly: true },
    ];
    const line = restoreLinesFromVersion(saved, { catalog: [], scopes, fallbackSiteId: 'legacy' }).lines[0];
    expect(line).toMatchObject({ priceId: null, isMonthly: true, price: 2500, qty: 3 });
  });

  it('does not relink an own position to a catalog row with the same name but another price', () => {
    const saved: CPVersionItem[] = [
      { siteId: 'site-1', name: 'РСПИ ПАК', unit: 'комплект', qty: 1, price: 12345, is_monthly: false },
    ];
    const restored = restoreLinesFromVersion(saved, { catalog: [catalogItem()], scopes, fallbackSiteId: 'legacy' });
    expect(restored.lines[0]).toMatchObject({ priceId: null, price: 12345 });
    expect(restored.detached).toBe(1);
  });

  it('skips snapshots without a usable name', () => {
    const result = restoreLinesFromVersion(
      [{ siteId: 'site-1', name: '  ', unit: 'шт', qty: 1, price: 10, is_monthly: false }],
      { catalog: [], scopes, fallbackSiteId: 'legacy' },
    );
    expect(result.lines).toHaveLength(0);
    expect(result.skipped).toBe(1);
  });

  it('round-trips lines through a saved version', () => {
    const lines = [
      { ...lineFromCatalogItem(catalogItem(), 'site-1'), name: 'Изменённая позиция', price: 12345.5 },
      { ...createManualLine('site-2'), name: 'Своя позиция', price: 999 },
    ];
    const restored = restoreLinesFromVersion(versionItemsFromLines(lines), {
      catalog: [catalogItem()],
      scopes,
      fallbackSiteId: 'legacy',
    }).lines;
    expect(restored.map((line) => [line.name, line.price, line.siteId, line.isMonthly])).toEqual([
      ['Изменённая позиция', 12345.5, 'site-1', false],
      ['Своя позиция', 999, 'site-2', false],
    ]);
  });

  it('freezes the printed period date in the snapshot and restores it', () => {
    const lines = [
      { ...lineFromCatalogItem(catalogItem(), 'site-1'), periodDate: '2026-03-01' },
      { ...createManualLine('site-2'), name: 'Своя позиция', price: 100 },
    ];
    const saved = versionItemsFromLines(lines, '2026-01-31');

    // Позиция без своей даты получает дату, напечатанную в документе.
    expect(saved[0].period_date).toBe('2026-03-01');
    expect(saved[1].period_date).toBe('2026-01-31');

    const restored = restoreLinesFromVersion(saved, {
      catalog: [catalogItem()],
      scopes,
      fallbackSiteId: 'legacy',
    }).lines;
    expect(restored.map((line) => line.periodDate)).toEqual(['2026-03-01', '2026-01-31']);
  });
});

describe('enrichLines', () => {
  it('keeps the shapes expected by the PDF and Excel generators', () => {
    const [view] = enrichLines([{ ...createManualLine('site-1'), name: ' Позиция ', unit: '', price: 10, qty: 3 }]);
    expect(view.item).toEqual({ name: 'Позиция', unit: 'комплект', price: 10 });
    expect(view.total).toBe(30);
  });
});
