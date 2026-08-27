import { useState } from 'react';
import { Sparkles, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  text: string;
  defaultOpen?: boolean;
}

export function AITipCollapsible({ text, defaultOpen = false }: Props) {
  const [open, setOpen] = useState(defaultOpen);

  const isLong = text.length > 120;
  const preview = isLong ? text.slice(0, 120) + '…' : text;

  return (
    <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[hsl(var(--ai-surface))] border border-[hsl(var(--ai-border))]">
      <Sparkles size={14} className="text-primary shrink-0 mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="typo-descriptor">
          {isLong && !open ? preview : text}
        </p>
        {isLong && (
          <button
            onClick={() => setOpen(!open)}
            className="mt-1 flex items-center gap-1 typo-descriptor text-primary hover:underline"
          >
            {open ? 'Свернуть' : 'Подробнее'}
            <ChevronDown size={12} className={cn('transition-transform', open && 'rotate-180')} />
          </button>
        )}
      </div>
    </div>
  );
}
