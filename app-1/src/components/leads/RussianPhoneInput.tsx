import { useCallback, useRef, type ChangeEvent, type ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { formatRussianPhoneEdit } from '@/lib/phone-format';

type Props = Omit<ComponentProps<typeof Input>, 'value' | 'onChange'> & {
  value: string;
  onValueChange: (value: string) => void;
};

export function RussianPhoneInput({ value, onValueChange, ...props }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const formatted = formatRussianPhoneEdit(
      input.value,
      input.selectionStart ?? input.value.length,
      (event.nativeEvent as InputEvent).inputType,
    );

    onValueChange(formatted.value);
    const restoreCaret = () => {
      if (inputRef.current && document.activeElement === inputRef.current) {
        inputRef.current.setSelectionRange(formatted.caret, formatted.caret);
      }
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(restoreCaret);
    else globalThis.setTimeout(restoreCaret, 0);
  }, [onValueChange]);

  return (
    <Input
      {...props}
      ref={inputRef}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      value={value}
      onChange={handleChange}
    />
  );
}
