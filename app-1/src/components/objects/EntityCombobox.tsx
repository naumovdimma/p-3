import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Plus, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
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
  const [panelWidth, setPanelWidth] = useState<number>();
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const updateWidth = () => setPanelWidth(rootRef.current?.offsetWidth);
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [open]);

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

  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    const option = panel.querySelector<HTMLElement>(`[data-option-index="${highlight}"]`);
    if (!option) return;
    const panelRect = panel.getBoundingClientRect();
    const optionRect = option.getBoundingClientRect();
    if (optionRect.bottom > panelRect.bottom) {
      panel.scrollTop += optionRect.bottom - panelRect.bottom;
    } else if (optionRect.top < panelRect.top) {
      panel.scrollTop -= panelRect.top - optionRect.top;
    }
  }, [highlight, open, matches.length]);

  const choose = (option: ComboboxOption) => {
    onChange(option.label);
    onSelect?.(option);
    setOpen(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setHighlight((current) => Math.min(Math.max(matches.length - 1, 0), current + 1));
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

  // Radix Dialog блокирует прокрутку фона и иначе перехватывает колесо над списком.
  const stopScrollPropagation = (event: React.SyntheticEvent) => event.stopPropagation();

  return (
    <Popover open={open && !disabled} onOpenChange={(next) => { if (!next) setOpen(false); }}>
      <PopoverAnchor asChild>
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
            aria-controls={open ? listId : undefined}
            aria-activedescendant={open && matches[highlight] ? `${listId}-option-${highlight}` : undefined}
            placeholder={placeholder}
            className="h-9 pl-8"
            onChange={(event) => { onChange(event.target.value); setOpen(true); }}
            onClick={() => setOpen(true)}
            onFocus={() => setOpen(true)}
            onKeyDown={handleKeyDown}
          />
        </div>
      </PopoverAnchor>
      <PopoverContent
        ref={panelRef}
        id={listId}
        role="listbox"
        align="start"
        side="bottom"
        sideOffset={4}
        collisionPadding={8}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => {
          if (rootRef.current?.contains(event.target as Node)) event.preventDefault();
        }}
        onWheel={stopScrollPropagation}
        onTouchMove={stopScrollPropagation}
        className="z-[80] overflow-auto overscroll-contain rounded-lg border-border p-0 shadow-lg"
        style={{ width: panelWidth, maxHeight: 'min(260px, var(--radix-popover-content-available-height, 260px))' }}
      >
        <div>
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
              id={`${listId}-option-${index}`}
              data-option-index={index}
              type="button"
              role="option"
              aria-selected={index === highlight}
              onMouseDown={(event) => event.preventDefault()}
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
              onMouseDown={(event) => event.preventDefault()}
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
      </PopoverContent>
    </Popover>
  );
}
