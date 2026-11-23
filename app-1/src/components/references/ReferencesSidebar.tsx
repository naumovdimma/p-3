import {
  Package, Cable, Hammer, PenTool, Wrench, Radio, Shield, ListChecks, ClipboardCheck, ClipboardList, Receipt, Building2, Repeat,
} from 'lucide-react';
import { refCategories } from '@/services/references-data';
import { cn } from '@/lib/utils';

const iconMap: Record<string, React.ElementType> = {
  Package, Cable, Hammer, PenTool, Wrench, Radio, Shield, ListChecks, ClipboardCheck, ClipboardList, Receipt, Building2, Repeat,
};

interface Props {
  active: string;
  onSelect: (id: string) => void;
}

export function ReferencesSidebar({ active, onSelect }: Props) {
  const groups = Array.from(new Set(refCategories.map((c) => c.group)));

  return (
    <aside className="w-56 shrink-0 border-r border-border bg-card overflow-auto scrollbar-thin py-3 px-2">
      {groups.map((group) => (
        <div key={group} className="mb-4">
          <p className="typo-section-label px-3 mb-1.5">{group}</p>
          {refCategories
            .filter((c) => c.group === group)
            .map((cat) => {
              const Icon = iconMap[cat.icon] || Package;
              const isActive = active === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => onSelect(cat.id)}
                  className={cn(
                    'flex items-center gap-2.5 w-full px-3 py-1.5 rounded-lg text-left transition-colors',
                    isActive
                      ? 'bg-primary/10 text-primary font-medium'
                      : 'text-muted-foreground hover:text-foreground hover:bg-accent'
                  )}
                  style={{ fontSize: '14px' }}
                >
                  <Icon size={15} />
                  <span className="truncate">{cat.label}</span>
                </button>
              );
            })}
        </div>
      ))}
    </aside>
  );
}
