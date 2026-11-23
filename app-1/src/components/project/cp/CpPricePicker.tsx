import { useMemo } from 'react';
import { MapPin, Package, Search } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { refCategories } from '@/services/references-data';
import type { CatalogPriceItem } from '@/services/catalog-price';

const priceCategories = refCategories.filter((category) => category.group === 'Прайс');

export type CatalogState = 'loading' | 'ready' | 'error';

interface Props {
  catalog: CatalogPriceItem[];
  state: CatalogState;
  activeCategory: string;
  onCategoryChange: (category: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
  scopes: Array<{ id: string; label: string }>;
  scopeId: string;
  onScopeChange: (scopeId: string) => void;
  /** "auto" keeps the section derived from the price category. */
  sections: Array<{ key: string; label: string }>;
  sectionValue: string;
  onSectionValueChange: (value: string) => void;
  /** Catalog ids already picked for the current scope. */
  selectedPriceIds: Set<string>;
  onToggle: (item: CatalogPriceItem, checked: boolean) => void;
  formatPrice: (value: number) => string;
}

/** Published price list with per-address selection of positions. */
export function CpPricePicker({
  catalog,
  state,
  activeCategory,
  onCategoryChange,
  search,
  onSearchChange,
  scopes,
  scopeId,
  onScopeChange,
  sections,
  sectionValue,
  onSectionValueChange,
  selectedPriceIds,
  onToggle,
  formatPrice,
}: Props) {
  const filtered = useMemo(() => catalog.filter((item) => {
    const matchSearch = !search || item.name.toLowerCase().includes(search.toLowerCase());
    const matchCategory = activeCategory === 'all' || item.category === activeCategory;
    return matchSearch && matchCategory;
  }), [catalog, search, activeCategory]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Package size={14} className="text-muted-foreground" />
        <h4 className="typo-section-label">Выбор позиций из прайса</h4>
      </div>

      {scopes.length > 0 && (
        <div className="space-y-1.5">
          <Label className="typo-descriptor flex items-center gap-1.5"><MapPin size={12} /> Позиции добавляются для</Label>
          <div className="flex flex-wrap gap-1.5">
            {scopes.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onScopeChange(tab.id)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                  scopeId === tab.id
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background text-muted-foreground border-border hover:bg-accent'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <Select value={activeCategory} onValueChange={onCategoryChange}>
        <SelectTrigger className="w-full h-8 text-sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Все</SelectItem>
          {priceCategories.map((tab) => (
            <SelectItem key={tab.id} value={tab.id}>{tab.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className="space-y-1.5">
        <Label className="typo-descriptor">Позиции добавляются в блок КП</Label>
        <Select value={sectionValue} onValueChange={onSectionValueChange}>
          <SelectTrigger className="w-full h-8 text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">Авто по категории прайса</SelectItem>
            {sections.map((section) => (
              <SelectItem key={section.key} value={section.key}>{section.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Поиск по прайсу…"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          className="pl-9 h-8 text-sm"
        />
      </div>

      <ScrollArea className="h-52 rounded-lg border border-border">
        <div className="p-1">
          {state === 'loading' ? (
            <p className="typo-descriptor text-center py-6">Загрузка опубликованного каталога…</p>
          ) : state === 'error' ? (
            <p className="text-destructive text-center py-6">Не удалось загрузить каталог</p>
          ) : filtered.length === 0 ? (
            <p className="typo-descriptor text-center py-6">Нет опубликованных позиций</p>
          ) : (
            filtered.map((item) => {
              const isChecked = selectedPriceIds.has(String(item.id));
              return (
                <label
                  key={item.id}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-md cursor-pointer hover:bg-accent/50 transition-colors"
                >
                  <Checkbox
                    checked={isChecked}
                    onCheckedChange={(checked) => onToggle(item, Boolean(checked))}
                    className="shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium leading-tight">{item.name}</p>
                    <p className="typo-descriptor text-xs mt-0.5">
                      {item.unit}{item.is_monthly ? ' · ежемесячно' : ''}
                    </p>
                  </div>
                  <span className="font-mono text-sm text-muted-foreground shrink-0">{formatPrice(item.price)}</span>
                </label>
              );
            })
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
