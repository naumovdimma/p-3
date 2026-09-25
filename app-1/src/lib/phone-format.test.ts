import { describe, expect, it } from 'vitest';
import { formatRussianPhone, formatRussianPhoneEdit, normalizePhoneForApi } from './phone-format';

describe('formatRussianPhone', () => {
  it('formats ten digits as a Russian number', () => {
    expect(formatRussianPhone('9991234567')).toBe('+7 (999) 123-45-67');
  });

  it('normalizes pasted Russian country and trunk prefixes', () => {
    expect(formatRussianPhone('+7 999 123 45 67')).toBe('+7 (999) 123-45-67');
    expect(formatRussianPhone('8 (999) 123-45-67')).toBe('+7 (999) 123-45-67');
  });

  it('supports incomplete input and preserves non-Russian international numbers', () => {
    expect(formatRussianPhone('9991')).toBe('+7 (999) 1');
    expect(formatRussianPhone('+44 20 7946 0958')).toBe('+44 20 7946 0958');
    expect(formatRussianPhone('')).toBe('');
  });
});

describe('formatRussianPhoneEdit', () => {
  it('clears the generated country code together with the last national digit', () => {
    expect(formatRussianPhoneEdit('+7 (999) 123-45-6', 17, 'deleteContentBackward')).toEqual({
      value: '+7 (999) 123-45-6',
      caret: 17,
    });
    expect(formatRussianPhoneEdit('+7 (', 4, 'deleteContentBackward')).toEqual({ value: '', caret: 0 });
  });

  it('keeps the caret next to the edited digit when deleting in the middle', () => {
    expect(formatRussianPhoneEdit('+7 (99) 123-45-67', 6, 'deleteContentBackward')).toEqual({
      value: '+7 (991) 234-56-7',
      caret: 6,
    });
  });
});

describe('normalizePhoneForApi', () => {
  it('sends complete Russian numbers as digits with the +7 country code', () => {
    expect(normalizePhoneForApi('+7 (903) 777-45-17')).toBe('+79037774517');
    expect(normalizePhoneForApi('8 (903) 777-45-17')).toBe('+79037774517');
    expect(normalizePhoneForApi('9037774517')).toBe('+79037774517');
  });

  it('preserves valid international numbers and rejects empty or incomplete input', () => {
    expect(normalizePhoneForApi('+44 20 7946 0958')).toBe('+442079460958');
    expect(normalizePhoneForApi('')).toBeNull();
    expect(normalizePhoneForApi('+7 (903) 77')).toBeNull();
    expect(normalizePhoneForApi('90377')).toBeNull();
  });
});
