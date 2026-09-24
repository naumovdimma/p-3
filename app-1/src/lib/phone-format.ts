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
