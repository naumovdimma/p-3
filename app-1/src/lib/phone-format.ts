/** Formats Russian phone input as +7 (xxx) xxx-xx-xx while preserving foreign numbers. */
export function formatRussianPhone(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';

  // Do not silently rewrite an explicitly international number that is not Russian.
  if (trimmed.startsWith('+') && !trimmed.startsWith('+7')) return trimmed;

  let digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+7')) digits = digits.slice(1);
  if (digits.length === 11 && (digits.startsWith('7') || digits.startsWith('8'))) digits = digits.slice(1);
  digits = digits.slice(0, 10);
  if (!digits) return trimmed.startsWith('+7') ? '+7' : '';

  let formatted = `+7 (${digits.slice(0, 3)}`;
  if (digits.length >= 3) formatted += ')';
  if (digits.length > 3) formatted += ` ${digits.slice(3, 6)}`;
  if (digits.length > 6) formatted += `-${digits.slice(6, 8)}`;
  if (digits.length > 8) formatted += `-${digits.slice(8, 10)}`;
  return formatted;
}

/** Returns an unambiguous international number for API/storage, or null if incomplete. */
export function normalizePhoneForApi(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) {
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  }

  if (digits.length === 10) return `+7${digits}`;
  if (digits.length === 11 && /^[78]/.test(digits)) return `+7${digits.slice(1)}`;
  return null;
}

/** Keep the caret attached to the same national digit while a masked value is edited. */
export function formatRussianPhoneEdit(
  value: string,
  selectionStart: number,
  inputType = 'insertText',
): { value: string; caret: number } {
  const trimmed = value.trim();
  const rawDigits = value.replace(/\D/g, '');
  const hasRussianPrefix = trimmed.startsWith('+7');
  const hasTrunkPrefix = !trimmed.startsWith('+') && rawDigits.length === 11 && /^[78]/.test(rawDigits);
  let nationalDigits = rawDigits;
  if (hasRussianPrefix && nationalDigits.startsWith('7')) nationalDigits = nationalDigits.slice(1);
  else if (hasTrunkPrefix) nationalDigits = nationalDigits.slice(1);

  // Once the last phone digit is deleted, remove the generated country prefix
  // too. Otherwise the mask leaves a permanent "+7 (" which is hard to erase.
  if (inputType.startsWith('delete') && nationalDigits.length === 0) {
    return { value: '', caret: 0 };
  }

  const formatted = formatRussianPhone(value);
  if (!formatted.startsWith('+7')) {
    return { value: formatted, caret: Math.min(selectionStart, formatted.length) };
  }

  const digitsBeforeCaret = value.slice(0, selectionStart).replace(/\D/g, '');
  let nationalDigitsBeforeCaret = digitsBeforeCaret.length;
  if (hasRussianPrefix && selectionStart >= 2 && digitsBeforeCaret.startsWith('7')) {
    nationalDigitsBeforeCaret -= 1;
  } else if (hasTrunkPrefix && selectionStart >= 1) {
    nationalDigitsBeforeCaret -= 1;
  }
  nationalDigitsBeforeCaret = Math.max(0, nationalDigitsBeforeCaret);

  if (nationalDigitsBeforeCaret === 0) {
    return { value: formatted, caret: formatted.startsWith('+7 (') ? 4 : formatted.length };
  }

  let seen = 0;
  for (let index = 0; index < formatted.length; index += 1) {
    if (!/\d/.test(formatted[index])) continue;
    if (index === 1) continue; // generated country code
    seen += 1;
    if (seen === nationalDigitsBeforeCaret) return { value: formatted, caret: index + 1 };
  }

  return { value: formatted, caret: formatted.length };
}
