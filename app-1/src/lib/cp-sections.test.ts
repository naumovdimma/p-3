import { describe, expect, it } from 'vitest';
import {
  CP_SECTIONS,
  cpSectionTitle,
  groupLinesBySection,
  normalizeCpSection,
  sectionForCategory,
  sortSectionKeys,
} from './cp-sections';

describe('sectionForCategory', () => {
  it('maps price categories to their default block', () => {
    expect(sectionForCategory('price-integration')).toBe('rso');
    expect(sectionForCategory('price-design')).toBe('rso');
    expect(sectionForCategory('price-channels')).toBe('channels');
    expect(sectionForCategory('price-maintenance')).toBe('maintenance');
    expect(sectionForCategory('price-equipment')).toBe('other');
    expect(sectionForCategory('price-installation')).toBe('other');
    expect(sectionForCategory('price-from-cp')).toBe('other');
  });

  it('sends unknown and empty categories to the default block', () => {
    expect(sectionForCategory('price-aps')).toBe('other');
    expect(sectionForCategory('')).toBe('other');
    expect(sectionForCategory(null)).toBe('other');
    expect(sectionForCategory(undefined)).toBe('other');
  });
});

describe('normalizeCpSection', () => {
  it('keeps known keys and falls back for legacy snapshots', () => {
    expect(normalizeCpSection('rspi')).toBe('rspi');
    expect(normalizeCpSection('maintenance')).toBe('maintenance');
    expect(normalizeCpSection('Работы и услуги')).toBe('other');
    expect(normalizeCpSection('')).toBe('other');
    expect(normalizeCpSection(null)).toBe('other');
  });
});

describe('cpSectionTitle', () => {
  it('uses the default titles and per-CP overrides', () => {
    expect(cpSectionTitle('rso')).toBe('Сопряжение ОСО с РСО');
    expect(cpSectionTitle('rso', { rso: '  Сопряжение с РСО  ' })).toBe('Сопряжение с РСО');
    expect(cpSectionTitle('rso', { rso: '   ' })).toBe('Сопряжение ОСО с РСО');
    expect(cpSectionTitle('unknown')).toBe('Прочие работы и оборудование');
  });
});

describe('sortSectionKeys', () => {
  it('deduplicates and orders blocks as in the constructor', () => {
    expect(sortSectionKeys(['other', 'rso', 'other', 'maintenance'])).toEqual(['rso', 'maintenance', 'other']);
    expect(sortSectionKeys([])).toEqual([]);
  });
});

describe('groupLinesBySection', () => {
  it('returns non-empty blocks in fixed order with separate totals', () => {
    const groups = groupLinesBySection([
      { section: 'other', isMonthly: false, total: 100.005 },
      { section: 'rso', isMonthly: false, total: 1000 },
      { section: 'maintenance', isMonthly: true, total: 500 },
      { isMonthly: false, total: 50 },
    ]);

    expect(groups.map((group) => group.key)).toEqual(['rso', 'maintenance', 'other']);
    expect(groups.map((group) => group.title)).toEqual([
      'Сопряжение ОСО с РСО',
      'Техническое обслуживание',
      'Прочие работы и оборудование',
    ]);

    const rso = groups[0];
    expect(rso.oneTime).toHaveLength(1);
    expect(rso.monthly).toHaveLength(0);
    expect(rso.oneTimeTotal).toBe(1000);

    const maintenance = groups[1];
    expect(maintenance.oneTimeTotal).toBe(0);
    expect(maintenance.monthlyTotal).toBe(500);

    const other = groups[2];
    expect(other.oneTimeTotal).toBe(150.01);
    expect(other.monthlyTotal).toBe(0);
  });

  it('applies custom titles and keeps every configured block available', () => {
    const groups = groupLinesBySection(
      [{ section: 'channels', isMonthly: false, total: 10 }],
      { channels: 'Каналы' },
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].title).toBe('Каналы');
    expect(CP_SECTIONS).toHaveLength(5);
  });
});
