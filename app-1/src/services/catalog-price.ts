import { http } from '@/services/http-client';

export interface CatalogPriceItem {
  id: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  price: number;
  vat_note?: string | null;
  /** Presentation alias used by the existing PDF generator. */
  note: string;
  status: 'draft' | 'published' | 'archived';
  sort_order: number;
}

/** The API is the source of truth; this client deliberately has no local fallback. */
export const catalogPriceApi = {
  async list(category?: string) {
    const items = await http.get<CatalogPriceItem[]>('/catalog-price-item', { category });
    return items.map((item) => ({ ...item, note: item.vat_note ?? '' }));
  },
};
