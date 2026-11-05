import { useState } from 'react';
import { Plus, Star, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { RussianPhoneInput } from '@/components/leads/RussianPhoneInput';
import { isValidEmailValue } from '@/lib/contact-values';

interface Props {
  label: string;
  kind: 'phone' | 'email';
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
  hint?: string;
  /** Скрыть верхнюю подпись, если заголовок уже есть у родителя. */
  compact?: boolean;
}

/**
 * Повторяемое поле контакта: несколько телефонов или email в одной карточке.
 * Первое значение — основное, его можно выбрать звездой.
 */
export function ContactValuesField({
  label, kind, values, onChange, placeholder, disabled, hint, compact,
}: Props) {
  const [touched, setTouched] = useState(false);
  const rows = values.length > 0 ? values : [''];
  const limitReached = rows.length >= 10;

  const updateRow = (index: number, value: string) => {
    const next = [...rows];
    next[index] = value;
    onChange(next);
  };

  const removeRow = (index: number) => {
    const next = rows.filter((_, i) => i !== index);
    onChange(next.length > 0 ? next : ['']);
  };

  const makePrimary = (index: number) => {
    if (index === 0) return;
    const next = [...rows];
    const [picked] = next.splice(index, 1);
    next.unshift(picked);
    onChange(next);
  };

  const invalidEmail = (value: string) => kind === 'email' && !isValidEmailValue(value);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        {compact ? <span /> : <Label className="typo-text font-medium">{label}</Label>}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
          disabled={disabled || limitReached}
          title={limitReached ? 'Можно добавить не более 10 значений' : undefined}
          onClick={() => onChange([...rows, ''])}
        >
          <Plus size={13} /> Добавить
        </Button>
      </div>

      <div className="space-y-1.5">
        {rows.map((value, index) => (
          <div key={index} className="flex items-center gap-1.5">
            {kind === 'phone' ? (
              <RussianPhoneInput
                value={value}
                disabled={disabled}
                placeholder={placeholder || '+7 (999) 123-45-67'}
                onValueChange={(next) => updateRow(index, next)}
                className={cn('h-9', invalidEmail(value) && 'border-destructive')}
              />
            ) : (
              <Input
                value={value}
                disabled={disabled}
                type="email"
                inputMode="email"
                placeholder={placeholder || 'email@example.com'}
                onChange={(event) => updateRow(index, event.target.value)}
                onBlur={() => setTouched(true)}
                className={cn('h-9', touched && invalidEmail(value) && 'border-destructive')}
              />
            )}

            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={cn('h-7 w-7 shrink-0', index === 0 ? 'text-primary' : 'text-muted-foreground hover:text-foreground')}
              title={index === 0 ? 'Основной контакт' : 'Сделать основным'}
              aria-label={index === 0 ? 'Основной контакт' : 'Сделать основным'}
              disabled={disabled || index === 0 || !value.trim()}
              onClick={() => makePrimary(index)}
            >
              <Star size={13} fill={index === 0 ? 'currentColor' : 'none'} />
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
              title="Удалить значение"
              aria-label="Удалить значение"
              disabled={disabled || (rows.length === 1 && !value.trim())}
              onClick={() => removeRow(index)}
            >
              <Trash2 size={13} />
            </Button>
          </div>
        ))}
      </div>

      <p className="typo-descriptor text-muted-foreground">
        {hint || (limitReached
          ? 'Достигнут предел: не более 10 значений одного типа.'
          : 'Звездой отметьте основной контакт. «Добавить» создаёт ещё один номер или адрес.')}
      </p>
      {touched && rows.some(invalidEmail) && (
        <p className="text-xs text-destructive">Проверьте формат email.</p>
      )}
    </div>
  );
}
