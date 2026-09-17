import { useState, useMemo, useEffect, useRef } from 'react';
import { Project, PaymentType, DirectCommercialFormat, AuctionFZ, CPVersion, CPVersionItem, CPEntityPricing } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import {
  User, Hash, Mail, Phone, MapPin, Calendar, Percent, DollarSign,
  FileText, Calculator, Landmark, ShoppingCart, Handshake, FileCheck,
  Plus, Minus, Trash2, Search, Package, Loader2,
} from 'lucide-react';
import { generateProjectCpByTemplate } from '@/services/cp-template-renderer';
import { filesApi } from '@/services/api';
import { refCategories } from '@/services/references-data';
import { catalogPriceApi, type CatalogPriceItem } from '@/services/catalog-price';
import { legalEntitiesApi, subscribeLegalEntities, toPdfCompany, type LegalEntity } from '@/services/legal-entities';
import { downloadBlob } from '@/services/docx-generators';
import { generateCPXlsx } from '@/services/cp-xlsx-generator';
import {
  documentTemplatesApi,
  resolveCpTemplate,
  subscribeDocumentTemplates,
  type DocumentTemplateMetadata,
} from '@/services/document-templates';

const MONTHLY_CATEGORIES = new Set(['price-maintenance', 'price-channels']);

const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  none: 'Не выбран',
  auction: 'Аукцион',
  quotation_portal: 'Котировка на Портале поставщиков',
  direct_portal: 'Прямой контракт на Портале поставщиков',
  direct_commercial: 'Прямой контракт коммерческий',
};

const PAYMENT_TYPE_ICONS: Record<PaymentType, React.ReactNode> = {
  none: <ShoppingCart size={14} />,
  auction: <Landmark size={14} />,
  quotation_portal: <FileCheck size={14} />,
  direct_portal: <Handshake size={14} />,
  direct_commercial: <Handshake size={14} />,
};

interface SelectedItem {
  priceId: string;
  qty: number;
  siteId: string; // '__common__' для общих позиций на весь проект
}

const COMMON_SCOPE = '__common__';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
  /** When provided, receives each generated CP file instead of triggering the internal upload flow. */
  onGenerated?: (blob: Blob, fileName: string) => void;
}

function fmt(n: number) {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(n);
}

function InfoRow({ label, value, icon }: { label: string; value: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-1">
      <div className="flex items-center gap-1.5 typo-descriptor">{icon}{label}</div>
      <span className="typo-text text-sm font-medium">{value || '—'}</span>
    </div>
  );
}

export function CPConstructorModal({ open, onOpenChange, project, onProjectUpdate, onGenerated }: Props) {
  const sales = project.sales;
  const qd = sales.questionnaire_data;

  const [selectedItems, setSelectedItems] = useState<SelectedItem[]>([]);
  const [catalog, setCatalog] = useState<CatalogPriceItem[]>([]);
  const [catalogState, setCatalogState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [priceSearch, setPriceSearch] = useState('');
  const [generating, setGenerating] = useState(false);
  const [entities, setEntities] = useState<LegalEntity[]>(() => legalEntitiesApi.list());
  const [activeTab, setActiveTab] = useState<string>('all');
  const [hydrationWarning, setHydrationWarning] = useState<string | undefined>();
  const [templates, setTemplates] = useState<DocumentTemplateMetadata[]>(() => documentTemplatesApi.list());
  const hydratedForOpen = useRef(false);
  useEffect(() => {
    if (!open) return;
    setCatalogState('loading');
    catalogPriceApi.list().then((items) => { setCatalog(items); setCatalogState('ready'); })
      .catch(() => setCatalogState('error'));
  }, [open]);
  useEffect(() => subscribeLegalEntities(() => setEntities(legalEntitiesApi.list())), []);
  useEffect(() => {
    const unsubscribe = subscribeDocumentTemplates(() => setTemplates(documentTemplatesApi.list()));
    if (open) {
      void legalEntitiesApi.load().catch(() => undefined);
      void documentTemplatesApi.load().catch(() => undefined);
    }
    return unsubscribe;
  }, [open]);
  // Restore the last snapshot when editing. Older snapshots did not persist the
  // catalog id or address scope, so resolve them by name and keep their legacy
  // scope (or the address embedded by older clients) when available.
  useEffect(() => {
    if (!open) {
      hydratedForOpen.current = false;
      return;
    }
    // Hydrate only once per dialog opening. Project updates (deadline, discount,
    // etc.) can replace the sales object while the dialog is open; rehydrating
    // from the last saved CP snapshot at that point would discard current picks.
    if (catalog.length === 0 || hydratedForOpen.current) return;
    hydratedForOpen.current = true;
    const latest = (sales.cp_versions ?? []).slice().sort((a, b) => b.version - a.version)[0];
    if (!latest?.items?.length) {
      setSelectedItems([]);
      setHydrationWarning(undefined);
      return;
    }
    const sites = project.sites && project.sites.length > 0 ? project.sites : [];
    const restored: SelectedItem[] = [];
    let missing = 0;
    for (const saved of latest.items) {
      const savedRecord = saved as CPVersionItem & { address?: string };
      const item = catalog.find((candidate) =>
        savedRecord.priceId != null
          ? String(candidate.id) === String(savedRecord.priceId)
          : candidate.name === savedRecord.name,
      );
      if (!item) { missing += 1; continue; }
      const siteId = savedRecord.siteId
        || sites.find((site) => site.address && site.address === savedRecord.address)?.id
        || (sites.length === 1 ? sites[0].id : sites.length === 0 ? `legacy-${project.id}` : COMMON_SCOPE);
      restored.push({ priceId: String(item.id), qty: Math.max(1, Number(saved.qty) || 1), siteId });
    }
    setSelectedItems(restored);
    setHydrationWarning(missing > 0 ? `Не удалось восстановить позиций: ${missing}. Проверьте каталог.` : undefined);
    if (missing > 0) toast.warning(`Часть позиций КП не найдена в каталоге: ${missing}`);
  }, [open, catalog, sales.cp_versions, project.sites, project.id]);
  const [siteScope, setSiteScope] = useState<string>(() => {
    if (project.sites && project.sites[0]?.id) return project.sites[0].id;
    return `legacy-${project.id}`;
  });

  // Fallback: if the project has no explicit sites (legacy projects created before
  // multi-address support), synthesize a single site from project.address so the
  // per-site UI still shows up.
  const projectSites = useMemo(() => {
    if (project.sites && project.sites.length > 0) return project.sites;
    return [{
      id: `legacy-${project.id}`,
      address: project.address || qd?.object_address || 'Адрес объекта',
      systems: [],
      object_type: 'commercial' as const,
    }];
  }, [project.sites, project.id, project.address, qd?.object_address]);

  const scopeTabs = [
    ...projectSites.map((s, i) => ({ id: s.id, label: s.address || `Адрес #${i + 1}` })),
    { id: COMMON_SCOPE, label: 'Общее' },
  ];

  const updateSales = async (partial: Partial<typeof sales>) => {
    await onProjectUpdate?.({ sales: { ...sales, ...partial } });
  };

  const selectedEntityIds = sales.cp_legal_entity_ids ?? (sales.cp_entity_pricing ? Object.keys(sales.cp_entity_pricing) : []);
  const selectedEntities = selectedEntityIds.map((id) => legalEntitiesApi.get(id) ?? entities.find((e) => e.id === id)).filter((e): e is LegalEntity => Boolean(e));
  const getEntityTemplate = (entity: LegalEntity) => resolveCpTemplate(entity, templates);
  const baseEntityPricing = sales.cp_entity_pricing ?? {};
  const getEntityPricing = (entity: LegalEntity): CPEntityPricing => {
    const old = baseEntityPricing[entity.id];
    const cost = baseOneTime + baseMonthly;
    const markup = old?.markup_percent ?? sales.cp_price_increase_percent ?? 0;
    const discount = old?.discount_percent ?? sales.cp_discount_percent ?? 0;
    const calculated = Math.round(cost * (1 + markup / 100) * (1 - discount / 100));
    return { legal_entity_id: entity.id, cost, markup_percent: markup, discount_percent: discount, manual_price: old?.manual_price, final_price: old?.manual_price ?? calculated, version: old?.version ?? 0, files: old?.files ?? [], updated_at: old?.updated_at ?? '' };
  };
  const updateEntityPricing = (entity: LegalEntity, patch: Partial<CPEntityPricing>) => {
    const next = { ...getEntityPricing(entity), ...patch };
    const calculated = Math.round(next.cost * (1 + (next.markup_percent ?? 0) / 100) * (1 - (next.discount_percent ?? 0) / 100));
    next.final_price = next.manual_price ?? calculated;
    updateSales({ cp_entity_pricing: { ...baseEntityPricing, [entity.id]: next } });
  };


  // Filter price catalog for picker
  const filteredCatalog = useMemo(() => {
    return catalog.filter((item) => {
      const matchSearch = !priceSearch || item.name.toLowerCase().includes(priceSearch.toLowerCase());
      const matchTab = activeTab === 'all' || item.category === activeTab;
      return matchSearch && matchTab;
    });
  }, [catalog, priceSearch, activeTab]);

  const addItem = (item: CatalogPriceItem) => {
    setSelectedItems(prev => {
      const priceId = String(item.id);
      const existing = prev.find(s => s.priceId === priceId && s.siteId === siteScope);
      if (existing) return prev.map(s => (s.priceId === priceId && s.siteId === siteScope) ? { ...s, qty: s.qty + 1 } : s);
      return [...prev, { priceId, qty: 1, siteId: siteScope }];
    });
  };

  const updateQty = (priceId: string, siteId: string, delta: number) => {
    setSelectedItems(prev => prev.map(s => {
      if (s.priceId !== priceId || s.siteId !== siteId) return s;
      const newQty = Math.max(1, s.qty + delta);
      return { ...s, qty: newQty };
    }));
  };

  const removeItem = (priceId: string, siteId: string) => {
    setSelectedItems(prev => prev.filter(s => !(s.priceId === priceId && s.siteId === siteId)));
  };

  // Compute totals
  const enrichedItems = selectedItems.map(s => {
    const item = catalog.find(p => String(p.id) === s.priceId);
    if (!item) return null;
    const isMonthly = MONTHLY_CATEGORIES.has(item.category);
    return { ...s, item, isMonthly, total: item.price * s.qty };
  });

  const validEnrichedItems = enrichedItems.filter((e): e is NonNullable<typeof e> => e !== null);
  const oneTimeItems = validEnrichedItems.filter(e => !e.isMonthly);
  const monthlyItems = validEnrichedItems.filter(e => e.isMonthly);

  const baseOneTime = oneTimeItems.reduce((sum, e) => sum + e.total, 0);
  const baseMonthly = monthlyItems.reduce((sum, e) => sum + e.total, 0);

  const applyAdjustments = (base: number, override?: number) => {
    if (override != null && override > 0) return override;
    let price = base;
    if (sales.cp_price_increase_percent) price += price * (sales.cp_price_increase_percent / 100);
    if (sales.cp_discount_percent) price -= price * (sales.cp_discount_percent / 100);
    return Math.round(price);
  };

  const finalOneTime = applyAdjustments(baseOneTime, sales.cp_price_override);
  const finalMonthly = applyAdjustments(baseMonthly);

  const categoryTabs = [
    { id: 'all', label: 'Все' },
    ...refCategories.map(c => ({ id: c.id, label: c.label })),
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calculator size={18} /> Конструктор КП
          </DialogTitle>
          <DialogDescription>
            Заявка {project.request_number} — {project.title}
          </DialogDescription>
          {hydrationWarning && <p className="text-sm text-amber-600">{hydrationWarning}</p>}
        </DialogHeader>

        <div className="space-y-5">
          {/* ── Client info ── */}
          <div className="rounded-lg border border-border p-4 space-y-1.5">
            <div className="flex items-center gap-2 mb-2">
              <User size={14} className="text-muted-foreground" />
              <h4 className="typo-section-label">Заказчик</h4>
            </div>
            <InfoRow label="ИНН" value={
              <div className="flex items-center gap-2">
                <span className="font-mono">{qd?.inn || '—'}</span>
                {qd?.inn && <Badge variant="outline" className="text-[10px] h-5">авто</Badge>}
              </div>
            } icon={<Hash size={12} />} />
            <InfoRow label="Организация" value={qd?.full_name || project.client_name} icon={<User size={12} />} />
            {projectSites.length > 0 ? (
              <div className="pt-1">
                <div className="flex items-start gap-1.5 typo-descriptor">
                  <MapPin size={12} className="mt-0.5 shrink-0" />
                  <div className="flex-1 space-y-0.5">
                    {projectSites.map((s, i) => (
                      <div key={s.id} className="typo-text text-sm">
                        <span className="text-muted-foreground mr-1">#{i + 1}</span>{s.address || '—'}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <InfoRow label="Адрес" value={qd?.object_address || project.address} icon={<MapPin size={12} />} />
            )}
            <InfoRow label="Телефон" value={qd?.contact_phone || project.client_phone} icon={<Phone size={12} />} />
            <InfoRow label="Почта" value={qd?.contact_email || project.client_email} icon={<Mail size={12} />} />
          </div>

          <Separator />

          {/* ── Deadline ── */}
          <div className="space-y-1.5">
            <Label className="typo-descriptor flex items-center gap-1.5"><Calendar size={12} /> Срок исполнения заказа</Label>
            <Input
              type="date"
              className="h-9 text-sm"
              value={sales.cp_deadline || ''}
              onChange={(e) => updateSales({ cp_deadline: e.target.value })}
            />
          </div>

          <Separator />

          {/* ── Price catalog picker ── */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package size={14} className="text-muted-foreground" />
                <h4 className="typo-section-label">Выбор позиций из прайса</h4>
              </div>
            </div>

            {/* Site scope selector */}
            {projectSites.length > 0 && (
              <div className="space-y-1.5">
                <Label className="typo-descriptor flex items-center gap-1.5"><MapPin size={12} /> Позиции добавляются для</Label>
                <div className="flex flex-wrap gap-1.5">
                  {scopeTabs.map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSiteScope(tab.id)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                        siteScope === tab.id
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

            {/* Category filter */}
            <Select value={activeTab} onValueChange={setActiveTab}>
              <SelectTrigger className="w-full h-8 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {categoryTabs.map(tab => (
                  <SelectItem key={tab.id} value={tab.id}>{tab.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Search */}
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Поиск по прайсу…"
                value={priceSearch}
                onChange={(e) => setPriceSearch(e.target.value)}
                className="pl-9 h-8 text-sm"
              />
            </div>

            {/* Catalog list with checkboxes */}
            <ScrollArea className="h-52 rounded-lg border border-border">
              <div className="p-1">
                {catalogState === 'loading' ? (
                  <p className="typo-descriptor text-center py-6">Загрузка опубликованного каталога…</p>
                ) : catalogState === 'error' ? (
                  <p className="text-destructive text-center py-6">Не удалось загрузить каталог</p>
                ) : filteredCatalog.length === 0 ? (
                  <p className="typo-descriptor text-center py-6">Нет опубликованных позиций</p>
                ) : (
                  filteredCatalog.map(item => {
                    const isChecked = selectedItems.some(s => s.priceId === String(item.id) && s.siteId === siteScope);
                    return (
                      <label
                        key={item.id}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-md cursor-pointer hover:bg-accent/50 transition-colors"
                      >
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={(checked) => {
                            if (checked) addItem(item);
                            else removeItem(String(item.id), siteScope);
                          }}
                          className="shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium leading-tight">{item.name}</p>
                          <p className="typo-descriptor text-xs mt-0.5">{item.unit}</p>
                        </div>
                        <span className="font-mono text-sm text-muted-foreground shrink-0">{fmt(item.price)}</span>
                      </label>
                    );
                  })
                )}
              </div>
            </ScrollArea>
          </div>

          <Separator />

          {/* ── Selected items table (grouped by site) ── */}
          {selectedItems.length > 0 && (
            <div className="space-y-5">
              {scopeTabs.map(tab => {
                const siteOneTime = oneTimeItems.filter(e => e.siteId === tab.id);
                const siteMonthly = monthlyItems.filter(e => e.siteId === tab.id);
                if (siteOneTime.length === 0 && siteMonthly.length === 0) return null;
                const siteOneTimeTotal = siteOneTime.reduce((s, e) => s + e.total, 0);
                const siteMonthlyTotal = siteMonthly.reduce((s, e) => s + e.total, 0);

                return (
                  <div key={tab.id} className="space-y-2 rounded-lg border border-border p-3">
                    <div className="flex items-center gap-1.5 text-foreground">
                      <MapPin size={13} className="text-muted-foreground" />
                      <p className="typo-descriptor font-semibold text-foreground">{tab.label}</p>
                    </div>

                    {siteOneTime.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="typo-descriptor text-xs">Разовые работы и оборудование</p>
                        <div className="rounded-md border border-border overflow-hidden">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="bg-muted/50">
                                <th className="text-left py-2 px-3 typo-descriptor font-medium">Наименование</th>
                                <th className="text-center py-2 px-3 typo-descriptor font-medium w-28">Кол-во</th>
                                <th className="text-right py-2 px-3 typo-descriptor font-medium">Сумма</th>
                                <th className="w-8"></th>
                              </tr>
                            </thead>
                            <tbody>
                              {siteOneTime.map(e => (
                                <tr key={`${e.siteId}-${e.priceId}`} className="border-t border-border">
                                  <td className="py-2 px-3">
                                    <p className="typo-text text-sm">{e.item.name}</p>
                                    <p className="typo-descriptor text-xs">{fmt(e.item.price)} / {e.item.unit}</p>
                                  </td>
                                  <td className="py-2 px-3">
                                    <div className="flex items-center justify-center gap-1">
                                      <button onClick={() => updateQty(e.priceId, e.siteId, -1)} className="p-0.5 rounded hover:bg-accent"><Minus size={12} /></button>
                                      <span className="w-8 text-center font-mono text-sm">{e.qty}</span>
                                      <button onClick={() => updateQty(e.priceId, e.siteId, 1)} className="p-0.5 rounded hover:bg-accent"><Plus size={12} /></button>
                                    </div>
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono font-medium">{fmt(e.total)}</td>
                                  <td className="py-2 pr-2">
                                    <button onClick={() => removeItem(e.priceId, e.siteId)} className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"><Trash2 size={13} /></button>
                                  </td>
                                </tr>
                              ))}
                              <tr className="border-t-2 border-border bg-muted/30">
                                <td colSpan={2} className="py-2 px-3 font-semibold text-xs">Итого (разовые)</td>
                                <td className="py-2 px-3 text-right font-mono font-semibold">{fmt(siteOneTimeTotal)}</td>
                                <td></td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {siteMonthly.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="typo-descriptor text-xs">Ежемесячные услуги</p>
                        <div className="rounded-md border border-border overflow-hidden">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="bg-muted/50">
                                <th className="text-left py-2 px-3 typo-descriptor font-medium">Наименование</th>
                                <th className="text-center py-2 px-3 typo-descriptor font-medium w-28">Кол-во</th>
                                <th className="text-right py-2 px-3 typo-descriptor font-medium">₽/мес</th>
                                <th className="w-8"></th>
                              </tr>
                            </thead>
                            <tbody>
                              {siteMonthly.map(e => (
                                <tr key={`${e.siteId}-${e.priceId}`} className="border-t border-border">
                                  <td className="py-2 px-3">
                                    <p className="typo-text text-sm">{e.item.name}</p>
                                    <p className="typo-descriptor text-xs">{fmt(e.item.price)} / {e.item.unit}</p>
                                  </td>
                                  <td className="py-2 px-3">
                                    <div className="flex items-center justify-center gap-1">
                                      <button onClick={() => updateQty(e.priceId, e.siteId, -1)} className="p-0.5 rounded hover:bg-accent"><Minus size={12} /></button>
                                      <span className="w-8 text-center font-mono text-sm">{e.qty}</span>
                                      <button onClick={() => updateQty(e.priceId, e.siteId, 1)} className="p-0.5 rounded hover:bg-accent"><Plus size={12} /></button>
                                    </div>
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono font-medium">{fmt(e.total)}</td>
                                  <td className="py-2 pr-2">
                                    <button onClick={() => removeItem(e.priceId, e.siteId)} className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"><Trash2 size={13} /></button>
                                  </td>
                                </tr>
                              ))}
                              <tr className="border-t-2 border-border bg-muted/30">
                                <td colSpan={2} className="py-2 px-3 font-semibold text-xs">Итого (ежемесячно)</td>
                                <td className="py-2 px-3 text-right font-mono font-semibold">{fmt(siteMonthlyTotal)}</td>
                                <td></td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Aggregate totals */}
              <div className="rounded-lg bg-muted/30 border border-border p-3 space-y-1">
                {oneTimeItems.length > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="typo-descriptor">Всего разовые (до скидки/наценки)</span>
                    <span className="font-mono font-semibold">{fmt(baseOneTime)}</span>
                  </div>
                )}
                {monthlyItems.length > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="typo-descriptor">Всего ежемесячные</span>
                    <span className="font-mono font-semibold">{fmt(baseMonthly)}/мес</span>
                  </div>
                )}
              </div>
            </div>
          )}


          {selectedItems.length === 0 && (
            <div className="text-center py-6 rounded-lg border border-dashed border-border">
              <Package size={24} className="mx-auto text-muted-foreground mb-2" />
              <p className="typo-descriptor">Добавьте позиции из прайса выше</p>
            </div>
          )}

          <Separator />

          {/* ── Pricing adjustments ── */}
          <div className="space-y-3">
            <h4 className="typo-section-label flex items-center gap-2"><DollarSign size={14} className="text-muted-foreground" /> Корректировка стоимости</h4>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="typo-descriptor flex items-center gap-1.5"><Percent size={12} /> Скидка (%)</Label>
                <Input type="number" className="h-9 text-sm" placeholder="0" min={0} max={100}
                  value={sales.cp_discount_percent ?? ''}
                  onChange={(e) => updateSales({ cp_discount_percent: e.target.value ? Number(e.target.value) : undefined })} />
              </div>
              <div className="space-y-1.5">
                <Label className="typo-descriptor flex items-center gap-1.5"><Percent size={12} /> Наценка (%)</Label>
                <Input type="number" className="h-9 text-sm" placeholder="0" min={0}
                  value={sales.cp_price_increase_percent ?? ''}
                  onChange={(e) => updateSales({ cp_price_increase_percent: e.target.value ? Number(e.target.value) : undefined })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="typo-descriptor flex items-center gap-1.5"><DollarSign size={12} /> Итоговая цена вручную — разовые (₽)</Label>
              <Input type="number" className="h-9 text-sm" placeholder="Оставьте пустым для авторасчёта"
                value={sales.cp_price_override ?? ''}
                onChange={(e) => updateSales({ cp_price_override: e.target.value ? Number(e.target.value) : undefined })} />
            </div>

            {/* Final price display */}
            <div className="space-y-2">
              {(oneTimeItems.length > 0 || sales.cp_price_override) && (
                <div className="flex items-center justify-between p-3 rounded-lg bg-primary/5 border border-primary/20">
                  <span className="font-semibold text-sm">Разовая стоимость</span>
                  <span className="text-lg font-bold font-mono text-primary">{fmt(finalOneTime)}</span>
                </div>
              )}
              {monthlyItems.length > 0 && (
                <div className="flex items-center justify-between p-3 rounded-lg bg-accent/50 border border-accent">
                  <span className="font-semibold text-sm">Ежемесячная стоимость</span>
                  <span className="text-lg font-bold font-mono text-foreground">{fmt(finalMonthly)}/мес</span>
                </div>
              )}
            </div>
          </div>

          <Separator />

          {/* ── Payment type ── */}
          <div className="space-y-3">
            <h4 className="typo-section-label flex items-center gap-2"><Landmark size={14} className="text-muted-foreground" /> Тип оплаты</h4>
            <Select value={sales.payment_type} onValueChange={(v) => updateSales({ payment_type: v as PaymentType })}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Выберите вариант оплаты" />
              </SelectTrigger>
              <SelectContent>
                {(Object.entries(PAYMENT_TYPE_LABELS) as [PaymentType, string][])
                  .filter(([k]) => k !== 'none')
                  .map(([key, label]) => (
                    <SelectItem key={key} value={key}>
                      <div className="flex items-center gap-2">{PAYMENT_TYPE_ICONS[key]}{label}</div>
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>

            {/* Auction */}
            {sales.payment_type === 'auction' && (
              <div className="space-y-3 p-3 rounded-lg bg-muted/30 border border-border">
                <div className="space-y-1.5">
                  <Label className="typo-descriptor">Площадка</Label>
                  <Input className="h-9 text-sm" placeholder="Название площадки"
                    value={sales.auction_platform || ''}
                    onChange={(e) => updateSales({ auction_platform: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="typo-descriptor">Какой ФЗ</Label>
                  <Select value={sales.auction_fz || ''} onValueChange={(v) => updateSales({ auction_fz: v as AuctionFZ })}>
                    <SelectTrigger className="w-full h-9"><SelectValue placeholder="Выберите ФЗ" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="44">44-ФЗ</SelectItem>
                      <SelectItem value="223">223-ФЗ</SelectItem>
                      <SelectItem value="other">Другой</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="typo-descriptor">Необходимые документы</Label>
                  <Textarea className="min-h-[60px] resize-none text-sm" placeholder="Перечислите документы..."
                    value={sales.auction_documents || ''}
                    onChange={(e) => updateSales({ auction_documents: e.target.value })} />
                </div>
              </div>
            )}

            {/* Direct commercial */}
            {sales.payment_type === 'direct_commercial' && (
              <div className="space-y-3 p-3 rounded-lg bg-muted/30 border border-border">
                <div className="space-y-1.5">
                  <Label className="typo-descriptor">Формат</Label>
                  <Select value={sales.direct_commercial_format || ''} onValueChange={(v) => updateSales({ direct_commercial_format: v as DirectCommercialFormat })}>
                    <SelectTrigger className="w-full h-9"><SelectValue placeholder="Выберите формат" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="paper">Бумага</SelectItem>
                      <SelectItem value="edo">ЭДО</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="typo-descriptor">Аванс</Label>
                    <div className="flex items-center gap-2">
                      <span className="typo-descriptor text-muted-foreground">В процентах</span>
                      <Switch checked={sales.advance_is_percent ?? true}
                        onCheckedChange={(v) => updateSales({ advance_is_percent: v })} />
                    </div>
                  </div>
                  <Input type="number" className="h-9 text-sm"
                    placeholder={sales.advance_is_percent !== false ? 'Процент аванса' : 'Сумма аванса (₽)'}
                    value={sales.advance_amount ?? ''}
                    onChange={(e) => updateSales({ advance_amount: e.target.value ? Number(e.target.value) : undefined })} />
                  <p className="typo-descriptor text-muted-foreground">Обычно — стоимость оборудования по КП</p>
                </div>
              </div>
            )}

            {/* Portal types */}
            {(sales.payment_type === 'quotation_portal' || sales.payment_type === 'direct_portal') && (
              <div className="p-3 rounded-lg bg-muted/30 border border-border">
                <p className="typo-descriptor text-muted-foreground">
                  {sales.payment_type === 'quotation_portal'
                    ? 'Котировка на Портале поставщиков — дополнительные параметры будут добавлены.'
                    : 'Прямой контракт на Портале поставщиков — дополнительные параметры будут добавлены.'}
                </p>
              </div>
            )}
          </div>

          <Separator />
          <div className="space-y-2">
            <h4 className="typo-section-label">Оформление КП</h4>
            <p className="typo-descriptor text-muted-foreground">
              Формат выбирается автоматически по связи юр. лица с шаблоном в справочнике документов.
              Если связи нет, используется универсальный формат Р-3 ГРУП.
            </p>
          </div>
          <Separator />
          <div className="space-y-3">
            <h4 className="typo-section-label flex items-center gap-2"><Landmark size={14} className="text-muted-foreground" /> Юр. лица КП</h4>
            <p className="typo-descriptor text-muted-foreground">Все записи справочника доступны для выбора, включая черновики и тестовые записи.</p>
            {entities.map((entity) => {
              const checked = selectedEntityIds.includes(entity.id);
              const pricing = getEntityPricing(entity);
              const template = getEntityTemplate(entity);
              return <div key={entity.id} className="rounded-md border border-border p-3 space-y-2">
                <label className="flex items-start gap-2 cursor-pointer">
                  <Checkbox checked={checked} onCheckedChange={(value) => updateSales({ cp_legal_entity_ids: value ? [...new Set([...selectedEntityIds, entity.id])] : selectedEntityIds.filter((id) => id !== entity.id) })} />
                  <span className="min-w-0 flex-1"><span className="typo-text font-medium">{entity.name}</span><span className="block typo-descriptor text-muted-foreground">ИНН {entity.inn || '—'} · {entity.status === 'draft' ? 'черновик' : entity.status === 'archived' ? 'архив' : 'опубликовано'}{(entity as LegalEntity & { is_test?: boolean }).is_test ? ' · тест' : ''}</span><span className="block text-xs text-primary mt-1">Оформление: {template.name}{entity.document_template_id ? '' : ' (fallback)'}</span></span>
                </label>
                {checked && <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pl-6">
                  <Input aria-label={`Себестоимость ${entity.name}`} type="number" placeholder="Себестоимость" value={pricing.cost || ''} onChange={(e) => updateEntityPricing(entity, { cost: Number(e.target.value) || 0 })} />
                  <Input aria-label={`Скидка ${entity.name}`} type="number" placeholder="Скидка %" value={pricing.discount_percent || ''} onChange={(e) => updateEntityPricing(entity, { discount_percent: Number(e.target.value) || 0 })} />
                  <Input aria-label={`Наценка ${entity.name}`} type="number" placeholder="Наценка %" value={pricing.markup_percent || ''} onChange={(e) => updateEntityPricing(entity, { markup_percent: Number(e.target.value) || 0 })} />
                  <Input aria-label={`Ручная цена ${entity.name}`} type="number" placeholder="Цена вручную" value={pricing.manual_price || ''} onChange={(e) => updateEntityPricing(entity, { manual_price: e.target.value ? Number(e.target.value) : undefined })} />
                  <div className="col-span-2 md:col-span-4 typo-text font-semibold">Итого: {fmt(pricing.final_price)}</div>
                </div>}
              </div>;
            })}
            {entities.length === 0 && <p className="typo-descriptor text-muted-foreground">Справочник юр. лиц пуст.</p>}
          </div>
        </div>

        <DialogFooter className="mt-4 sm:justify-between gap-2">
          <div className="flex items-center gap-2"><Badge variant="outline" className="typo-descriptor">Версия по юр. лицу: {Math.max(0, ...selectedEntities.map((e) => getEntityPricing(e).version)) + 1}</Badge></div>

          <Button
            className="gap-1.5"
            disabled={selectedItems.length === 0 || generating}
            onClick={async () => {
              setGenerating(true);
              try {
                if (selectedEntities.length === 0) { toast.error('Выберите хотя бы одно юр. лицо'); return; }
                const dateStr = new Date().toISOString().slice(0, 10);
                const generated: Array<{ blob: Blob; fileName: string; mime: string }> = [];
                const nextPricing: Record<string, CPEntityPricing> = { ...baseEntityPricing };
                for (const entity of selectedEntities) {
                  const pricing = getEntityPricing(entity);
                  const template = getEntityTemplate(entity);
                  const blob = generateProjectCpByTemplate(template, project, oneTimeItems, monthlyItems, pricing.final_price, finalMonthly, undefined, toPdfCompany(entity));
                  const safeLabel = entity.name.replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '_').slice(0, 40);
                  const fileName = `КП_${project.request_number}_${safeLabel}_v${pricing.version + 1}_${dateStr}.pdf`;
                  const xlsxBlob = await generateCPXlsx(project, oneTimeItems, monthlyItems, pricing.final_price, finalMonthly, undefined, toPdfCompany(entity));
                  const xlsxName = fileName.replace(/\.pdf$/i, '.xlsx');
                  generated.push({ blob, fileName, mime: 'application/pdf' });
                  generated.push({ blob: xlsxBlob, fileName: xlsxName, mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
                  nextPricing[entity.id] = { ...pricing, template_id: String(template.id), version: pricing.version + 1, files: [fileName, xlsxName], updated_at: new Date().toISOString() };
                }

                if (generated.length === 0) {
                  toast.error('Нет позиций для генерации');
                  return;
                }

                for (const g of generated) {
                  if (onGenerated) {
                    onGenerated(g.blob, g.fileName);
                  } else {
                    const file = new File([g.blob], g.fileName, { type: g.mime });
                    try {
                      await filesApi.upload(project.id, file, 'cp');
                    } catch (e) {
                      console.error('Failed to upload CP to backend', e);
                      throw new Error(`Не удалось сохранить файл «${g.fileName}»`);
                    }
                  }
                  if (g.mime === 'application/pdf') {
                    const url = URL.createObjectURL(g.blob);
                    window.open(url, '_blank');
                  } else {
                    downloadBlob(g.blob, g.fileName);
                  }
                }

                // The versions/cards read project files through useProjectFiles.
                // Notify that hook after the uploads finish so generated links
                // become available immediately, without leaving stale "not
                // found" placeholders until the next tab visit.
                window.dispatchEvent(new CustomEvent('project-files-changed', {
                  detail: { projectId: project.id },
                }));

                const nextVersion: CPVersion = {
                  id: `cpv-${Date.now()}`,
                  version: (sales.cp_versions?.length ?? 0) + 1,
                  created_at: new Date().toISOString(),
                  total_one_time: finalOneTime,
                  total_monthly: finalMonthly,
                  files: generated.map(g => g.fileName),
                  items: enrichedItems.map(e => ({
                    priceId: e.priceId,
                    siteId: e.siteId,
                    name: e.item.name,
                    unit: e.item.unit,
                    qty: e.qty,
                    price: e.item.price,
                    is_monthly: e.isMonthly,
                  })),
                };
                await updateSales({
                  cp_generated: true,
                  cp_status: 'generated',
                  // Do not carry the removed user-facing КП kind into new snapshots.
                  cp_kind: undefined,
                  cp_entity_pricing: nextPricing,
                  cp_legal_entity_ids: selectedEntityIds,
                  cp_versions: [...(sales.cp_versions ?? []), nextVersion],
                  cp_outcome: sales.cp_outcome && sales.cp_outcome !== 'pending' ? 'pending' : (sales.cp_outcome ?? 'pending'),
                });
                toast.success(
                  generated.length > 1
                    ? `Сформировано КП: ${generated.length}`
                    : (sales.cp_generated ? 'КП переформировано' : 'КП сформировано'),
                );
                onOpenChange(false);
              } catch (e) {
                console.error('CP generation failed', e);
                const message = e instanceof Error && e.message ? e.message : 'неизвестная ошибка';
                toast.error(`Ошибка генерации КП: ${message}`);
              } finally {
                setGenerating(false);
              }
            }}
          >
            {generating ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
            {sales.cp_generated ? 'Сформировать повторно' : 'Сформировать КП'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
