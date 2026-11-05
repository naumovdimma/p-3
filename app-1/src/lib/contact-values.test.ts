import { describe, expect, it } from 'vitest';
import {
  contactValuesList,
  isValidEmailValue,
  normalizeEmailValue,
} from './contact-values';

describe('contact values', () => {
  it('accepts normal addresses and rejects separators inside the local part', () => {
    expect(isValidEmailValue('qa1@example.com')).toBe(true);
    expect(isValidEmailValue('user+tag@mail.ru')).toBe(true);
    expect(isValidEmailValue('kjhsf;vh@mail.ru')).toBe(false);
    expect(isValidEmailValue('bad@')).toBe(false);
  });

  it('normalizes old decorated email values', () => {
    expect(normalizeEmailValue('"qa1@example.com" <qa1@example.com>')).toBe('qa1@example.com');
  });

  it('keeps the primary value first and removes duplicates', () => {
    expect(contactValuesList('+7 900 000-00-01', ['+7 900 000-00-02', '+7 900 000-00-01']))
      .toEqual(['+7 900 000-00-01', '+7 900 000-00-02']);
  });
});
