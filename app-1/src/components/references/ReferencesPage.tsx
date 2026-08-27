import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Search } from 'lucide-react';
import { ReferencesSidebar } from './ReferencesSidebar';
import { ReferenceContent } from './ReferenceContent';

export function ReferencesPage() {
  const [activeCategory, setActiveCategory] = useState('price-equipment');
  const [search, setSearch] = useState('');

  return (
    <div className="flex h-full overflow-hidden">
      <ReferencesSidebar active={activeCategory} onSelect={setActiveCategory} />

      <div className="flex-1 flex flex-col overflow-hidden bg-card">
        <div className="px-6 pt-4 pb-3 shrink-0 border-b border-border">
          <div className="relative max-w-md">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Поиск по прайсу…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
        </div>

        <div className="flex-1 overflow-auto scrollbar-thin px-6 py-4">
          <ReferenceContent activeCategory={activeCategory} search={search} />
        </div>
      </div>
    </div>
  );
}
