import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { contactHref, contactValuesList, extraContactValues, primaryContactValue } from '@/lib/contact-values';

interface Props {
  kind: 'phone' | 'email';
  primary?: string;
  values?: string[] | null;
  className?: string;
  emptyLabel?: string;
}

/**
 * Компактный показ контакта: основной телефон/email + раскрываемый список
 * дополнительных. Используется во всех карточках, чтобы данные читались одинаково.
 */
export function ContactValuesSummary({ kind, primary, values, className, emptyLabel = '—' }: Props) {
  const [open, setOpen] = useState(false);
  const all = contactValuesList(primary, values);
  const main = primaryContactValue(primary, values);
  const extra = extraContactValues(primary, values);

  if (!main) return <span className={cn('typo-descriptor', className)}>{emptyLabel}</span>;

  return (
    <span className={cn('inline-flex min-w-0 flex-col gap-1', className)}>
      <span className="flex min-w-0 items-center gap-1.5">
        <a
          href={contactHref(main, kind)}
          className={cn('truncate text-primary hover:underline', kind === 'phone' && 'font-mono')}
        >
          {main}
        </a>
        {extra.length > 0 && (
          <button
            type="button"
            className="inline-flex shrink-0 items-center gap-0.5 rounded px-1 text-xs text-muted-foreground hover:text-foreground"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
          >
            ещё {extra.length}
            {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        )}
      </span>
      {open && extra.length > 0 && (
        <span className="flex flex-col gap-0.5 border-l border-border pl-2">
          {all.slice(1).map((value) => (
            <a
              key={value}
              href={contactHref(value, kind)}
              className={cn('truncate text-primary hover:underline', kind === 'phone' && 'font-mono')}
            >
              {value}
            </a>
          ))}
        </span>
      )}
    </span>
  );
}
