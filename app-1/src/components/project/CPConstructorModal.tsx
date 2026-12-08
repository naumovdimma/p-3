import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar, Calculator, FileText, Hash, Loader2, Mail, MapPin, Phone, User,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import type { CPEntityPricing, Project } from '@/types/project';
import { catalogPriceApi, type CatalogPriceItem } from '@/services/catalog-price';
import { documentTemplatesApi, resolveCpTemplate, subscribeDocumentTemplates, type DocumentTemplateMetadata } from '@/services/document-templates';
import { legalEntitiesApi, subscribeLegalEntities, type LegalEntity } from '@/services/legal-entities';
import {
  COMMON_SCOPE,
  applyPriceAdjustments,
  createManualLine,
  enrichLines,
  findCatalogSource,
  hasCpManualPrice,
  isLineValid,
  lineFromCatalogItem,
  lineNeedsPriceUpdate,
  normalizePrice,
  restoreLinesFromVersion,
  summarizeLines,
  type CpLine,
} from '@/lib/cp-constructor';
import { type CpSectionKey } from '@/lib/cp-sections';
import { normalizePeriodDate } from '@/lib/cp-periods';
import { projectSystemKeys } from '@/lib/cp-text-blocks';
import { cpCustomerFromObject, cpRecipient, type CpCustomerObject } from '@/lib/cp-recipient';
import { objectsApi, subscribeObjects } from '@/services/object-passports';
import { CpEntitiesSection } from './cp/CpEntitiesSection';
import { CpLinesTable } from './cp/CpLinesTable';
import { CpPricePicker, type CatalogState } from './cp/CpPricePicker';
import { CpPricingSection } from './cp/CpPricingSection';
import { CpSaveToPriceDialog } from './cp/CpSaveToPriceDialog';
import { CpTextBlocksEditor } from './cp/CpTextBlocksEditor';
import { useCpGeneration } from './cp/useCpGeneration';
import { useCpTextBlocks } from './cp/useCpTextBlocks';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
  /** When provided, receives each generated CP file instead of triggering the internal upload flow. */
  onGenerated?: (blob: Blob, fileName: string) => void;
}

function fmt(n: number) {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency', currency: 'RUB', minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(n);
}

function apiErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) return 'неизвестная ошибка';
  const json = error.message.match(/\{[\s\S]*\}$/);
  if (json) {
    try {
      const parsed = JSON.parse(json[0]) as { message?: unknown };
      if (typeof parsed.message === 'string' && parsed.message.trim()) return parsed.message;
    } catch {
      // Not every backend failure carries a JSON body; fall through to the raw text.
    }
  }
  return error.message;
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

  // Заказчик печатается из паспорта связанного объекта: в карточке проекта
  // поле «Имя / Компания» может хранить контактное лицо, а не организацию.
  const objectId = project.object_id || project.sites?.find((site) => site.object_id)?.object_id;
  const [customerObject, setCustomerObject] = useState<CpCustomerObject | undefined>(
    () => cpCustomerFromObject(objectId ? objectsApi.get(String(objectId)) : undefined),
  );

  useEffect(() => {
    if (!open) return undefined;
    const syncFromCache = () => {
      setCustomerObject(
        cpCustomerFromObject(objectId ? objectsApi.get(String(objectId)) : undefined),
      );
    };
    syncFromCache();
    const unsubscribe = subscribeObjects(syncFromCache);
    if (objectId) {
      void objectsApi
        .fetchById(String(objectId))
        .then(() => syncFromCache())
        .catch(() => {});
    }
    return unsubscribe;
  }, [open, objectId]);

  const recipient = cpRecipient(project, customerObject);

  const [lines, setLines] = useState<CpLine[]>([]);
  const [catalog, setCatalog] = useState<CatalogPriceItem[]>([]);
  const [catalogState, setCatalogState] = useState<CatalogState>('loading');
  const [priceSearch, setPriceSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [entities, setEntities] = useState<LegalEntity[]>(() => legalEntitiesApi.list());
  const [templates, setTemplates] = useState<DocumentTemplateMetadata[]>(() => documentTemplatesApi.list());
  const [restoreHint, setRestoreHint] = useState<string | undefined>();
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [savingLineKey, setSavingLineKey] = useState<string | null>(null);
  const [pricePromptLine, setPricePromptLine] = useState<CpLine | null>(null);
  const hydratedForOpen = useRef(false);

  // Fallback: legacy projects created before multi-address support still need a
  // single address, so the per-site UI keeps working.
  const projectSites = useMemo(() => {
    const sites = project.sites && project.sites.length > 0
      ? project.sites
      : [{
        id: `legacy-${project.id}`,
        address: project.address || qd?.object_address || 'Адрес объекта',
      }];
    return sites.map((site, index) => ({
      id: site.id,
      label: site.address || `Адрес #${index + 1}`,
      address: site.address,
    }));
  }, [project.sites, project.id, project.address, qd?.object_address]);

  const scopeTabs = useMemo(
    () => [...projectSites, { id: COMMON_SCOPE, label: 'Общее', address: undefined }],
    [projectSites],
  );

  const [siteScope, setSiteScope] = useState<string>(() => projectSites[0]?.id ?? COMMON_SCOPE);

  useEffect(() => {
    if (!open) return;
    setCatalogState('loading');
    catalogPriceApi.list()
      .then((items) => { setCatalog(items); setCatalogState('ready'); })
      .catch(() => setCatalogState('error'));
  }, [open]);

  useEffect(() => {
    const unsubscribe = subscribeLegalEntities(() => setEntities(legalEntitiesApi.list()));
    return () => { unsubscribe(); };
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeDocumentTemplates(() => setTemplates(documentTemplatesApi.list()));
    if (open) {
      void legalEntitiesApi.load().catch(() => undefined);
      void documentTemplatesApi.load().catch(() => undefined);
    }
    return () => { unsubscribe(); };
  }, [open]);

  // Restore the last snapshot when editing. Positions added or corrected in the
  // constructor are rebuilt from the snapshot itself, so they are never lost
  // when the price list no longer has a matching row.
  useEffect(() => {
    if (!open) {
      hydratedForOpen.current = false;
      setPricePromptLine(null);
      setFocusKey(null);
      setSavingLineKey(null);
      return;
    }
    // Hydrate only once per dialog opening. Project updates (deadline, discount,
    // etc.) can replace the sales object while the dialog is open; rehydrating
    // from the last saved CP snapshot at that point would discard current picks.
    if (catalog.length === 0 || hydratedForOpen.current) return;
    hydratedForOpen.current = true;
    const latest = (sales.cp_versions ?? []).slice().sort((a, b) => b.version - a.version)[0];
    if (!latest?.items?.length) {
      setLines([]);
      setRestoreHint(undefined);
      return;
    }
    const restored = restoreLinesFromVersion(latest.items, {
      catalog,
      scopes: projectSites,
      fallbackSiteId: `legacy-${project.id}`,
    });
    setLines(restored.lines);
    setRestoreHint(restored.detached > 0
      ? `Позиций вне прайса: ${restored.detached}. Они сохранены в КП как есть.`
      : undefined);
  }, [open, catalog, sales.cp_versions, projectSites, project.id]);

  // Keep the latest sales snapshot in a ref so delayed saves (text blocks,
  // debounced inputs) never overwrite fields changed after they were scheduled.
  const salesRef = useRef(sales);
  salesRef.current = sales;

  const updateSales = async (partial: Partial<typeof sales>) => {
    await onProjectUpdate?.({ sales: { ...salesRef.current, ...partial } });
  };

  const { textBlocks, changeTextBlocks } = useCpTextBlocks({ project, open, updateSales });

  const selectedEntityIds = sales.cp_legal_entity_ids ?? (sales.cp_entity_pricing ? Object.keys(sales.cp_entity_pricing) : []);
  const selectedEntities = selectedEntityIds
    .map((id) => legalEntitiesApi.get(id) ?? entities.find((entity) => entity.id === id))
    .filter((entity): entity is LegalEntity => Boolean(entity));
  const getEntityTemplate = (entity: LegalEntity) => resolveCpTemplate(entity, templates);
  const baseEntityPricing = sales.cp_entity_pricing ?? {};

  const totals = summarizeLines(lines);
  const enrichedLines = enrichLines(lines);
  const oneTimeItems = enrichedLines.filter((line) => !line.isMonthly);
  const monthlyItems = enrichedLines.filter((line) => line.isMonthly);
  const usesManualTotal = hasCpManualPrice(sales.cp_price_override);
  const finalOneTime = applyPriceAdjustments(totals.baseOneTime, {
    override: sales.cp_price_override,
    increasePercent: sales.cp_price_increase_percent,
    discountPercent: sales.cp_discount_percent,
  });
  const finalMonthly = applyPriceAdjustments(totals.baseMonthly, {
    increasePercent: sales.cp_price_increase_percent,
    discountPercent: sales.cp_discount_percent,
  });

  const calculateEntityPrice = (pricing: Pick<CPEntityPricing, 'cost' | 'manual_price' | 'markup_percent' | 'discount_percent'>) =>
    usesManualTotal ? finalOneTime : applyPriceAdjustments(pricing.cost, {
      override: pricing.manual_price,
      increasePercent: pricing.markup_percent ?? sales.cp_price_increase_percent,
      discountPercent: pricing.discount_percent ?? sales.cp_discount_percent,
    });

  const getEntityPricing = (entity: LegalEntity): CPEntityPricing => {
    const old = baseEntityPricing[entity.id];
    const pricing = {
      cost: totals.baseOneTime,
      markup_percent: old?.markup_percent,
      discount_percent: old?.discount_percent,
      manual_price: old?.manual_price,
    };
    return {
      legal_entity_id: entity.id,
      ...pricing,
      final_price: calculateEntityPrice(pricing),
      version: old?.version ?? 0,
      files: old?.files ?? [],
      updated_at: old?.updated_at ?? '',
    };
  };

  const updateEntityPricing = (entity: LegalEntity, patch: Partial<CPEntityPricing>) => {
    const next = { ...getEntityPricing(entity), ...patch };
    next.final_price = calculateEntityPrice(next);
    void updateSales({ cp_entity_pricing: { ...baseEntityPricing, [entity.id]: next } });
  };

  const selectedPriceIds = useMemo(
    () => new Set(lines.filter((line) => line.siteId === siteScope && line.priceId).map((line) => line.priceId as string)),
    [lines, siteScope],
  );

  const toggleCatalogItem = (item: CatalogPriceItem, checked: boolean) => {
    setLines((prev) => {
      const id = String(item.id);
      if (!checked) return prev.filter((line) => !(line.priceId === id && line.siteId === siteScope));
      if (prev.some((line) => line.priceId === id && line.siteId === siteScope)) return prev;
      return [...prev, lineFromCatalogItem(item, siteScope, 1)];
    });
  };

  const changeQty = (key: string, delta: number) => {
    setLines((prev) => prev.map((line) => (
      line.key === key ? { ...line, qty: Math.max(1, line.qty + delta) } : line
    )));
  };

  const updateLine = (
    key: string,
    patch: Pick<CpLine, 'name' | 'unit' | 'price' | 'qty' | 'isMonthly' | 'section'>,
  ) => {
    setLines((prev) => prev.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  };

  /** Дата периода общая для объединённой ячейки и для кнопки «единая дата». */
  const changePeriods = (keys: string[], date: string) => {
    const next = normalizePeriodDate(date);
    setLines((prev) => prev.map((line) => (
      keys.includes(line.key) ? { ...line, periodDate: next } : line
    )));
  };

  const removeLine = (key: string) => {
    setLines((prev) => prev.filter((line) => line.key !== key));
    setPricePromptLine((current) => (current?.key === key ? null : current));
  };

  const addManualLine = () => {
    const line = createManualLine(siteScope, false);
    setLines((prev) => [...prev, line]);
    setFocusKey(line.key);
  };

  const renameSection = (key: CpSectionKey, title: string) => {
    void updateSales({
      cp_section_titles: { ...(sales.cp_section_titles ?? {}), [key]: title },
    });
  };

  const persistLineToPrice = async (line: CpLine, mode: 'create' | 'update', note = '') => {
    setSavingLineKey(line.key);
    try {
      const result = await catalogPriceApi.saveFromCp({
        mode,
        id: mode === 'update' && line.priceId ? Number(line.priceId) : undefined,
        name: line.name.trim(),
        unit: line.unit.trim() || 'комплект',
        price: normalizePrice(line.price),
        is_monthly: line.isMonthly,
        // The note belongs to a brand-new position; updating a shared row keeps its existing note.
        ...(mode === 'create' && note.trim() ? { vat_note: note.trim() } : {}),
      });
      const saved: CatalogPriceItem = { ...result.item, price: Number(result.item.price) };
      setCatalog((prev) => {
        const index = prev.findIndex((item) => item.id === saved.id);
        if (index < 0) return [...prev, saved];
        const next = [...prev];
        next[index] = saved;
        return next;
      });
      setLines((prev) => prev.map((item) => (
        item.key === line.key
          ? {
            ...item,
            priceId: String(saved.id),
            name: saved.name,
            unit: saved.unit,
            price: Number(saved.price),
            isMonthly: Boolean(saved.is_monthly),
          }
          : item
      )));
      setPricePromptLine(null);
      toast.success(mode === 'update'
        ? 'Позиция обновлена в прайсе'
        : 'Позиция добавлена в прайс «Из КП»');
    } catch (error) {
      console.error('Failed to save CP line to price list', error);
      toast.error(`Не удалось сохранить позицию в прайс: ${apiErrorMessage(error)}`);
    } finally {
      setSavingLineKey(null);
    }
  };

  const handleSaveToPrice = (line: CpLine) => {
    if (!line.name.trim()) {
      toast.error('Укажите название позиции перед сохранением в прайс');
      return;
    }
    const source = findCatalogSource(line, catalog);
    if (source && lineNeedsPriceUpdate(line, catalog)) {
      setPricePromptLine(line);
      return;
    }
    if (!source) {
      void persistLineToPrice(line, 'create');
      return;
    }
    toast.info('Позиция совпадает с прайсом');
  };

  const { generating, generate: handleGenerate } = useCpGeneration({
    project,
    sales,
    textBlocks,
    lines,
    oneTimeItems,
    monthlyItems,
    finalOneTime,
    finalMonthly,
    selectedEntityIds,
    selectedEntities,
    baseEntityPricing,
    getEntityPricing,
    getEntityTemplate,
    customerObject,
    updateSales,
    onOpenChange,
    onGenerated,
  });

  const promptSource = pricePromptLine ? findCatalogSource(pricePromptLine, catalog) : undefined;
  const hasInvalidLines = lines.some((line) => !isLineValid(line));
  const deadlineYear = sales.cp_deadline ? Number(sales.cp_deadline.slice(0, 4)) : 0;
  const deadlineYearInvalid =
    Boolean(sales.cp_deadline) && (deadlineYear < 2000 || deadlineYear > 2100);

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Calculator size={18} /> Конструктор КП
            </DialogTitle>
            <DialogDescription>
              Заявка {project.request_number} — {project.title}
            </DialogDescription>
            {restoreHint && <p className="text-sm text-amber-600">{restoreHint}</p>}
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
              <InfoRow label="Заказчик" value={recipient.organization} icon={<User size={12} />} />
              <InfoRow
                label="Контактное лицо"
                value={[recipient.contactName, recipient.contactPosition].filter(Boolean).join(', ')}
                icon={<User size={12} />}
              />
              <div className="pt-1">
                <div className="flex items-start gap-1.5 typo-descriptor">
                  <MapPin size={12} className="mt-0.5 shrink-0" />
                  <div className="flex-1 space-y-0.5">
                    {projectSites.map((site, index) => (
                      <div key={site.id} className="typo-text text-sm">
                        <span className="text-muted-foreground mr-1">#{index + 1}</span>{site.address || '—'}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <InfoRow label="Телефон" value={recipient.contactPhone} icon={<Phone size={12} />} />
              <InfoRow label="Почта" value={recipient.contactEmail} icon={<Mail size={12} />} />
            </div>

            <Separator />

            {/* ── Deadline ── */}
            <div className="space-y-1.5">
              <Label className="typo-descriptor flex items-center gap-1.5"><Calendar size={12} /> Срок исполнения заказа</Label>
              <Input
                type="date"
                className="h-9 text-sm"
                min="2000-01-01"
                max="2100-12-31"
                value={sales.cp_deadline || ''}
                onChange={(event) => void updateSales({ cp_deadline: event.target.value })}
              />
              {deadlineYearInvalid && (
                <p className="text-xs text-destructive">
                  Проверьте год: он должен состоять из четырёх цифр, например 12.12.2027.
                </p>
              )}
            </div>

            <Separator />

            <CpPricePicker
              catalog={catalog}
              state={catalogState}
              activeCategory={activeCategory}
              onCategoryChange={setActiveCategory}
              search={priceSearch}
              onSearchChange={setPriceSearch}
              scopes={scopeTabs}
              scopeId={siteScope}
              onScopeChange={setSiteScope}
              sectionTitles={sales.cp_section_titles ?? {}}
              selectedPriceIds={selectedPriceIds}
              onToggle={toggleCatalogItem}
              formatPrice={fmt}
            />

            <Separator />

            <CpLinesTable
              lines={lines}
              catalog={catalog}
              scopes={scopeTabs}
              focusKey={focusKey}
              onFocusHandled={() => setFocusKey(null)}
              savingKey={savingLineKey}
              onQtyChange={changeQty}
              onRemove={removeLine}
              onUpdate={updateLine}
              onSaveToPrice={handleSaveToPrice}
              onAddManual={addManualLine}
              sectionTitles={sales.cp_section_titles ?? {}}
              onRenameSection={renameSection}
              formatPrice={fmt}
              periodFallbackDate={sales.cp_deadline}
              mergePeriods={sales.cp_merge_periods !== false}
              onMergePeriodsChange={(merge) => void updateSales({ cp_merge_periods: merge })}
              onPeriodChange={changePeriods}
            />

            <CpTextBlocksEditor
              blocks={textBlocks}
              systems={projectSystemKeys(project)}
              onChange={changeTextBlocks}
            />

            {totals.oneTimeCount + totals.monthlyCount > 0 && (
              <div className="rounded-lg bg-muted/30 border border-border p-3 space-y-1">
                {totals.oneTimeCount > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="typo-descriptor">Всего разовые (до скидки/наценки)</span>
                    <span className="font-mono font-semibold">{fmt(totals.baseOneTime)}</span>
                  </div>
                )}
                {totals.monthlyCount > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="typo-descriptor">Всего ежемесячные</span>
                    <span className="font-mono font-semibold">{fmt(totals.baseMonthly)}/мес</span>
                  </div>
                )}
              </div>
            )}

            <CpPricingSection
              sales={sales}
              updateSales={(partial) => void updateSales(partial)}
              totals={totals}
              finalOneTime={finalOneTime}
              finalMonthly={finalMonthly}
              formatPrice={fmt}
            />

            <CpEntitiesSection
              entities={entities}
              selectedIds={selectedEntityIds}
              usesManualTotal={usesManualTotal}
              pricingFor={getEntityPricing}
              templateNameFor={(entity) => getEntityTemplate(entity).name}
              onToggle={(entityId, checked) => void updateSales({
                cp_legal_entity_ids: checked
                  ? [...new Set([...selectedEntityIds, entityId])]
                  : selectedEntityIds.filter((id) => id !== entityId),
              })}
              onPricingChange={updateEntityPricing}
              formatPrice={fmt}
            />
          </div>

          <DialogFooter className="mt-4 sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="typo-descriptor">
                Версия по юр. лицу: {Math.max(0, ...selectedEntities.map((entity) => getEntityPricing(entity).version)) + 1}
              </Badge>
            </div>

            <Button
              className="gap-1.5"
              disabled={lines.length === 0 || hasInvalidLines || generating}
              onClick={handleGenerate}
            >
              {generating ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
              {sales.cp_generated ? 'Сформировать повторно' : 'Сформировать КП'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CpSaveToPriceDialog
        line={pricePromptLine}
        source={promptSource ? { name: promptSource.name, unit: promptSource.unit, price: Number(promptSource.price) } : undefined}
        saving={Boolean(savingLineKey)}
        onOpenChange={(next) => { if (!next) setPricePromptLine(null); }}
        onChoose={(mode, note) => {
          if (pricePromptLine) void persistLineToPrice(pricePromptLine, mode, note);
        }}
        formatPrice={fmt}
      />
    </>
  );
}
