import { describe, expect, it } from 'vitest';
import {
  buildPeriodCells,
  formatPeriodDate,
  normalizePeriodDate,
  resolvePeriodDate,
  sortRowsByPeriod,
} from './cp-periods';

describe('normalizePeriodDate', () => {
  it('keeps a valid calendar day and rejects a broken year', () => {
    expect(normalizePeriodDate('2026-01-31')).toBe('2026-01-31');
    expect(normalizePeriodDate('0023-12-12')).toBeUndefined();
    expect(normalizePeriodDate('2026-02-30')).toBeUndefined();
    expect(normalizePeriodDate('')).toBeUndefined();
    expect(normalizePeriodDate(undefined)).toBeUndefined();
  });
});

describe('formatPeriodDate', () => {
  it('prints dd.mm.yyyy and keeps the fallback label without a date', () => {
    expect(formatPeriodDate('2026-01-31')).toBe('31.01.2026');
    expect(formatPeriodDate(undefined, '40 р.дн.')).toBe('40 р.дн.');
  });
});

describe('resolvePeriodDate', () => {
  it('prefers the line date over the project deadline', () => {
    expect(resolvePeriodDate({ periodDate: '2026-03-01' }, '2026-01-31')).toBe('2026-03-01');
    expect(resolvePeriodDate({}, '2026-01-31')).toBe('2026-01-31');
    expect(resolvePeriodDate({ periodDate: '0023-12-12' }, '2026-01-31')).toBe('2026-01-31');
  });
});

describe('sortRowsByPeriod', () => {
  it('keeps addresses together and sorts dates inside one address', () => {
    const rows = [
      { key: 'a', siteId: 's1', periodDate: '2026-03-01' },
      { key: 'b', siteId: 's2', periodDate: '2026-02-01' },
      { key: 'c', siteId: 's1', periodDate: '2026-02-01' },
      { key: 'd', siteId: 's1' },
    ];
    expect(sortRowsByPeriod(rows).map((row) => row.key)).toEqual(['c', 'a', 'd', 'b']);
  });
});

describe('buildPeriodCells', () => {
  it('merges equal dates of one address instead of summing them', () => {
    const rows = [
      { key: 'a', siteId: 's1', periodDate: '2026-03-01' },
      { key: 'b', siteId: 's1', periodDate: '2026-03-01' },
      { key: 'c', siteId: 's1', periodDate: '2026-02-01' },
    ];
    const cells = buildPeriodCells(rows);

    expect(cells.map((cell) => ({ label: cell.label, span: cell.span, covered: cell.covered }))).toEqual([
      { label: '01.03.2026', span: 2, covered: false },
      { label: '01.03.2026', span: 1, covered: true },
      { label: '01.02.2026', span: 1, covered: false },
    ]);
  });

  it('does not merge one date across addresses and can be disabled', () => {
    const rows = [
      { key: 'a', siteId: 's1', periodDate: '2026-03-01' },
      { key: 'b', siteId: 's2', periodDate: '2026-03-01' },
      { key: 'c', siteId: 's2', periodDate: '2026-03-01' },
    ];
    expect(buildPeriodCells(rows).map((cell) => cell.span)).toEqual([1, 2, 1]);
    expect(buildPeriodCells(rows, { merge: false }).map((cell) => cell.span)).toEqual([1, 1, 1]);
  });

  it('uses the project deadline and never merges missing dates', () => {
    const rows = [{ key: 'a', siteId: 's1' }, { key: 'b', siteId: 's1' }];

    expect(buildPeriodCells(rows, { fallbackDate: '2026-01-31' }).map((cell) => cell.label))
      .toEqual(['31.01.2026', '31.01.2026']);
    expect(buildPeriodCells(rows, { fallbackLabel: '40 р.дн.' }).map((cell) => cell.span))
      .toEqual([1, 1]);
    expect(buildPeriodCells(rows, { fallbackLabel: '40 р.дн.' })[0].label).toBe('40 р.дн.');
  });
});
