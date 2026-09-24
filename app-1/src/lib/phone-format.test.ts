import { describe, expect, it } from 'vitest';
import { formatRussianPhone, formatRussianPhoneEdit } from './phone-format';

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
