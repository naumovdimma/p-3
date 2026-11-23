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
  /** True when the position is billed for a calendar month. */
  is_monthly?: boolean;
  /** Set when the position was added or changed in the КП constructor. */
  cp_saved_at?: string | null;
}

export type CatalogPriceOrigin = 'cp';

export interface SaveCpPricePayload {
  /** Update the catalog row the КП line came from, or create a separate position. */
  mode: 'create' | 'update';
  id?: number;
  name: string;
  unit: string;
  price: number;
  is_monthly?: boolean;
  vat_note?: string;
}

export interface SaveCpPriceResult {
  item: CatalogPriceItem;
  created: boolean;
}

/** Fields the reference book may change on an existing price position. */
export interface UpdateCatalogPricePayload {
  name?: string;
  unit?: string;
  price?: number;
  vat_note?: string;
  is_monthly?: boolean;
}

/** The API is the source of truth; this client deliberately has no local fallback. */
export const catalogPriceApi = {
  async list(options: { category?: string; origin?: CatalogPriceOrigin } = {}) {
    const items = await http.get<CatalogPriceItem[]>('/catalog-price-item', {
      category: options.category,
      origin: options.origin,
    });
    return items.map((item) => ({ ...item, note: item.vat_note ?? '' }));
  },
  /** Store a CP line in the shared price list (create a position or update its source). */
  async saveFromCp(payload: SaveCpPricePayload) {
    const result = await http.post<SaveCpPriceResult>('/catalog-price-item/save-from-cp', payload);
    return { ...result, item: { ...result.item, note: result.item.vat_note ?? '' } };
  },
  async update(id: number, payload: UpdateCatalogPricePayload) {
    const item = await http.patch<CatalogPriceItem>(`/catalog-price-item/${id}`, payload);
    return { ...item, price: Number(item.price), note: item.vat_note ?? '' };
  },
};
