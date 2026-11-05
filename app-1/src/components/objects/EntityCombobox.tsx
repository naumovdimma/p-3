import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Plus, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface ComboboxOption {
  id: string;
  label: string;
  description?: string;
  phone?: string;
  email?: string;
  inn?: string;
  address?: string;
  kind?: 'lead' | 'object' | 'site_contact';
  sourceId?: string;
  /** Заказчик, к которому относится контактное лицо (для приоритета в списке). */
  customerName?: string;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  onSelect?: (option: ComboboxOption) => void;
  options: ComboboxOption[];
  placeholder?: string;
  loading?: boolean;
  emptyLabel?: string;
  createLabel?: string;
  onCreate?: (query: string) => void;
  disabled?: boolean;
  inputId?: string;
}

const normalize = (value: string) => value.trim().toLowerCase();

/**
 * Поле с поиском по существующей базе. Текст можно вводить свободно, но новая
 * запись создаётся только явным действием «Создать…», без автодобавления.
 */
export function EntityCombobox({
  value, onChange, onSelect, options, placeholder, loading, emptyLabel = 'Совпадений не найдено',
  createLabel = 'Создать новую запись', onCreate, disabled, inputId,
}: Props) {
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const matches = useMemo(() => {
    const query = normalize(value);
    const list = query
      ? options.filter((option) =>
          [option.label, option.inn, option.phone, option.email, option.address]
            .some((field) => normalize(field || '').includes(query)))
      : options;
    return list.slice(0, 8);
  }, [options, value]);

  useEffect(() => { setHighlight(0); }, [value, open]);

  const choose = (option: ComboboxOption) => {
    onChange(option.label);
    onSelect?.(option);
    setOpen(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setHighlight((current) => Math.min(matches.length - 1, current + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setHighlight((current) => Math.max(0, current - 1));
    } else if (event.key === 'Enter') {
      if (open && matches[highlight]) {
        event.preventDefault();
        choose(matches[highlight]);
      }
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
      <Input
        id={inputId}
        value={value}
        disabled={disabled}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        placeholder={placeholder}
        className="h-9 pl-8"
        onChange={(event) => { onChange(event.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
      />
      {open && !disabled && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-1 max-h-[260px] overflow-auto rounded-lg border border-border bg-popover shadow-lg"
        >
          {loading && (
            <div className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
              <Loader2 size={14} className="animate-spin" /> Загрузка…
            </div>
          )}
          {!loading && matches.length === 0 && (
            <div className="px-3 py-2 text-sm text-muted-foreground">{emptyLabel}</div>
          )}
          {matches.map((option, index) => (
            <button
              key={option.id}
              type="button"
              role="option"
              aria-selected={index === highlight}
              onMouseEnter={() => setHighlight(index)}
              onClick={() => choose(option)}
              className={cn(
                'flex w-full items-start gap-2 px-3 py-2 text-left transition-colors hover:bg-muted/60',
                index === highlight && 'bg-muted/60',
              )}
            >
              <Check size={14} className={cn('mt-0.5 shrink-0', value === option.label ? 'text-primary' : 'opacity-0')} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{option.label}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[option.description, option.phone, option.email, option.inn ? `ИНН ${option.inn}` : '', option.address]
                    .filter(Boolean).join(' · ') || '—'}
                </span>
              </span>
            </button>
          ))}
          {onCreate && (
            <button
              type="button"
              onClick={() => { setOpen(false); onCreate(value.trim()); }}
              className="flex w-full items-center gap-2 border-t border-border px-3 py-2 text-left text-sm text-primary hover:bg-muted/60"
            >
              <Plus size={14} />
              <span className="truncate">
                {value.trim() ? `${createLabel}: «${value.trim()}»` : createLabel}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
