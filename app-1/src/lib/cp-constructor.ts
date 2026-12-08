import {
  DEFAULT_CP_SECTION,
  normalizeCpSection,
  sectionForCategory,
  type CpSectionKey,
} from '@/lib/cp-sections';
import type { CPVersionItem } from '@/types/project';
import type { CatalogPriceItem } from '@/services/catalog-price';
import { normalizePeriodDate, resolvePeriodDate } from '@/lib/cp-periods';

/** Scope id for lines that apply to the whole project instead of one address. */
export const COMMON_SCOPE = '__common__';

/** Legacy categories that were billed monthly before the API exposed `is_monthly`. */
export const MONTHLY_CATEGORIES = new Set(['price-maintenance', 'price-channels']);

/**
 * One editable CP line. Lines keep their own name/unit/price so a proposal can
 * contain positions that never existed in the price list and so a saved version
 * restores exactly what the client received.
 */
export interface CpLine {
  /** Stable client-side key; catalog ids are not unique across addresses. */
  key: string;
  /** Price list row the line was taken from, when it still exists. */
  priceId: string | null;
  siteId: string;
  name: string;
  unit: string;
  price: number;
  qty: number;
  isMonthly: boolean;
  /** Раздел КП (блок по системе), по умолчанию — «прочее». */
  section?: CpSectionKey;
  /** Дата периода предоставления (YYYY-MM-DD); пусто — берётся срок заказа. */
  periodDate?: string;
}

export interface CpLineView extends CpLine {
  item: { name: string; unit: string; price: number };
  total: number;
}

export interface CpTotals {
  baseOneTime: number;
  baseMonthly: number;
  oneTimeCount: number;
  monthlyCount: number;
}

export interface CpScopeSummary {
  id: string;
  label: string;
  oneTime: CpLineView[];
  monthly: CpLineView[];
  oneTimeTotal: number;
  monthlyTotal: number;
}

export interface CpScope {
  id: string;
  label: string;
  address?: string;
}

let lineSequence = 0;

/** Unique key for a new line; separate from the catalog id on purpose. */
export function nextLineKey(): string {
  lineSequence += 1;
  return `cp-line-${Date.now().toString(36)}-${lineSequence}`;
}

export function normalizeQty(value: unknown): number {
  const parsed = Math.floor(Number(value));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export function normalizePrice(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100) / 100;
}

/** Monthly nature comes from the API flag with the legacy category as fallback. */
export function isMonthlyItem(item: Pick<CatalogPriceItem, 'category' | 'is_monthly'>): boolean {
  if (typeof item.is_monthly === 'boolean') return item.is_monthly;
  return MONTHLY_CATEGORIES.has(item.category);
}

export function lineFromCatalogItem(
  item: CatalogPriceItem,
  siteId: string,
  qty = 1,
  key: string = nextLineKey(),
  section?: CpSectionKey,
): CpLine {
  return {
    key,
    priceId: String(item.id),
    siteId,
    name: item.name,
    unit: item.unit,
    price: normalizePrice(item.price),
    qty: normalizeQty(qty),
    isMonthly: isMonthlyItem(item),
    section: section ?? sectionForCategory(item.category),
  };
}

export function createManualLine(
  siteId: string,
  isMonthly = false,
  key: string = nextLineKey(),
  section: CpSectionKey = DEFAULT_CP_SECTION,
): CpLine {
  return { key, priceId: null, siteId, name: '', unit: 'комплект', price: 0, qty: 1, isMonthly, section };
}

export function findCatalogSource(line: CpLine, catalog: CatalogPriceItem[]): CatalogPriceItem | undefined {
  if (!line.priceId) return undefined;
  return catalog.find((item) => String(item.id) === line.priceId);
}

/**
 * A line needs a price-list action when it is a local position or when its
 * name/unit/price no longer matches the catalog row it was taken from.
 */
export function lineNeedsPriceUpdate(line: CpLine, catalog: CatalogPriceItem[]): boolean {
  const source = findCatalogSource(line, catalog);
  if (!source) return true;
  return source.name.trim() !== line.name.trim()
    || source.unit.trim() !== line.unit.trim()
    || Math.abs(normalizePrice(source.price) - normalizePrice(line.price)) > 0.009;
}

/** Lines without a name or with a broken quantity cannot be generated. */
export function isLineValid(line: CpLine): boolean {
  return line.name.trim().length > 0 && line.qty > 0;
}

export function lineTotal(line: CpLine): number {
  return Math.round(normalizePrice(line.price) * normalizeQty(line.qty) * 100) / 100;
}

export function enrichLines(lines: CpLine[]): CpLineView[] {
  return lines.map((line) => {
    const price = normalizePrice(line.price);
    const qty = normalizeQty(line.qty);
    return {
      ...line,
      price,
      qty,
      item: { name: line.name.trim(), unit: line.unit.trim() || 'комплект', price },
      total: Math.round(price * qty * 100) / 100,
    };
  });
}

export function summarizeLines(lines: CpLine[]): CpTotals {
  const totals = enrichLines(lines).reduce<CpTotals>((acc, line) => {
    if (line.isMonthly) {
      acc.baseMonthly += line.total;
      acc.monthlyCount += 1;
    } else {
      acc.baseOneTime += line.total;
      acc.oneTimeCount += 1;
    }
    return acc;
  }, { baseOneTime: 0, baseMonthly: 0, oneTimeCount: 0, monthlyCount: 0 });
  return {
    ...totals,
    baseOneTime: Math.round(totals.baseOneTime * 100) / 100,
    baseMonthly: Math.round(totals.baseMonthly * 100) / 100,
  };
}

export function hasCpManualPrice(value: number | undefined): boolean {
  return value != null && Number.isFinite(Number(value)) && Number(value) >= 0;
}

/** Overall discount/markup, with a manual one-time override taking precedence. */
export function applyPriceAdjustments(
  base: number,
  options: { override?: number; increasePercent?: number; discountPercent?: number } = {},
): number {
  if (hasCpManualPrice(options.override)) {
    return normalizePrice(options.override);
  }
  let price = base;
  if (options.increasePercent) price += price * (Number(options.increasePercent) / 100);
  if (options.discountPercent) price -= price * (Number(options.discountPercent) / 100);
  return normalizePrice(price);
}

export interface CpTotalRow {
  label: string;
  amount: number;
  isFinal: boolean;
}

/** Reconcile the printed or displayed line amounts with the effective total. */
export function cpTotalRows(base: number, final: number, label: string, isMonthly = false): CpTotalRow[] {
  const subtotal = normalizePrice(base);
  const difference = normalizePrice(Math.abs(subtotal - final));
  if (difference === 0) return [{ label, amount: final, isFinal: true }];

  const isDiscount = final < subtotal;
  const period = isMonthly ? 'ежемесячно' : 'разово';
  return [
    { label: `Сумма позиций (${period})`, amount: subtotal, isFinal: false },
    { label: `${isDiscount ? 'Скидка' : 'Наценка'} (${period})`, amount: isDiscount ? -difference : difference, isFinal: false },
    { label: `${label} (с учётом ${isDiscount ? 'скидки' : 'наценки'})`, amount: final, isFinal: true },
  ];
}

export function cpDocumentTotals(
  oneTimeItems: ReadonlyArray<{ total: number }>,
  monthlyItems: ReadonlyArray<{ total: number }>,
  finalOneTime: number,
  finalMonthly: number,
  labels = { oneTime: 'Итого разово', monthly: 'Итого ежемесячно' },
): CpTotalRow[] {
  const sum = (items: ReadonlyArray<{ total: number }>) => items.reduce((total, item) => total + item.total, 0);
  return [
    ...(oneTimeItems.length > 0 || finalOneTime > 0
      ? cpTotalRows(sum(oneTimeItems), finalOneTime, labels.oneTime)
      : []),
    ...(monthlyItems.length > 0
      ? cpTotalRows(sum(monthlyItems), finalMonthly, labels.monthly, true)
      : []),
  ];
}

/** Group editable lines by address (or the common scope) for display. */
export function groupLinesByScope(lines: CpLine[], scopes: CpScope[]): CpScopeSummary[] {
  const views = enrichLines(lines);
  return scopes.map((scope) => {
    const scoped = views.filter((line) => line.siteId === scope.id);
    const oneTime = scoped.filter((line) => !line.isMonthly);
    const monthly = scoped.filter((line) => line.isMonthly);
    const sum = (rows: CpLineView[]) => Math.round(rows.reduce((total, row) => total + row.total, 0) * 100) / 100;
    return {
      id: scope.id,
      label: scope.label,
      oneTime,
      monthly,
      oneTimeTotal: sum(oneTime),
      monthlyTotal: sum(monthly),
    };
  }).filter((scope) => scope.oneTime.length > 0 || scope.monthly.length > 0);
}

/** Snapshot of the proposal lines stored in `sales.cp_versions`. */
export function versionItemsFromLines(lines: CpLine[], fallbackPeriodDate?: string): CPVersionItem[] {
  return lines.map((line) => ({
    priceId: line.priceId ?? undefined,
    siteId: line.siteId,
    section: line.section,
    name: line.name.trim(),
    unit: line.unit.trim() || 'комплект',
    qty: normalizeQty(line.qty),
    price: normalizePrice(line.price),
    is_monthly: line.isMonthly,
    // В снимок попадает уже напечатанная дата: позднее изменение срока заказа
    // не должно менять прошлую версию КП.
    period_date: resolvePeriodDate(line, fallbackPeriodDate),
  }));
}

export interface RestoreResult {
  lines: CpLine[];
  /** Saved lines that could not be restored at all (empty name). */
  skipped: number;
  /** Restored lines that no longer have a price list row (own or archived positions). */
  detached: number;
}

function resolveScopeId(
  saved: CPVersionItem & { address?: string },
  scopes: CpScope[],
  fallbackSiteId: string,
): string {
  if (saved.siteId) return saved.siteId;
  const byAddress = saved.address
    ? scopes.find((scope) => scope.address && scope.address === saved.address)?.id
    : undefined;
  if (byAddress) return byAddress;
  if (scopes.length === 1) return scopes[0].id;
  if (scopes.length === 0) return fallbackSiteId;
  return COMMON_SCOPE;
}

/**
 * Rebuild editable lines from the last saved version. Saved name/unit/price are
 * authoritative: positions added or corrected in the constructor must survive a
 * re-open even when the price list no longer contains them.
 */
export function restoreLinesFromVersion(
  savedItems: Array<CPVersionItem & { address?: string }>,
  context: { catalog: CatalogPriceItem[]; scopes: CpScope[]; fallbackSiteId: string },
): RestoreResult {
  const lines: CpLine[] = [];
  let skipped = 0;
  let detached = 0;

  for (const saved of savedItems) {
    const savedPrice = Number(saved.price);
    const source = saved.priceId
      ? context.catalog.find((item) => String(item.id) === String(saved.priceId))
      // Legacy snapshots have no catalog id. Match them only when both the name
      // and the stored price still exist in the catalog, so an own position is
      // never relinked to an unrelated catalog row that shares its name.
      : context.catalog.find((item) => item.name.trim() === String(saved.name ?? '').trim()
        && (!Number.isFinite(savedPrice) || Math.abs(normalizePrice(item.price) - normalizePrice(savedPrice)) <= 0.009));
    const name = String(saved.name ?? source?.name ?? '').trim();
    if (!name) {
      skipped += 1;
      continue;
    }
    const price = Number.isFinite(savedPrice) ? normalizePrice(savedPrice) : normalizePrice(source?.price);
    const isMonthly = typeof saved.is_monthly === 'boolean'
      ? saved.is_monthly
      : source
        ? isMonthlyItem(source)
        : false;
    if (!source) detached += 1;
    lines.push({
      key: nextLineKey(),
      priceId: source ? String(source.id) : null,
      siteId: resolveScopeId(saved, context.scopes, context.fallbackSiteId),
      section: saved.section
        ? normalizeCpSection(saved.section)
        : sectionForCategory(source?.category),
      name,
      unit: String(saved.unit ?? '').trim() || source?.unit || 'комплект',
      price,
      qty: normalizeQty(saved.qty),
      isMonthly,
      periodDate: normalizePeriodDate(saved.period_date),
    });
  }

  return { lines, skipped, detached };
}
