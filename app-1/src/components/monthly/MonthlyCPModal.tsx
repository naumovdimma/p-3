import { useEffect, useMemo, useState } from 'react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Calculator, User, Hash, Phone, Mail, MapPin, Percent, Wrench,
  CalendarClock, Copy, FileText, Loader2, ArrowLeft, Users, Building2,
} from 'lucide-react';
import type { QuestionnaireData, ProjectSite } from '@/types/project';
import type { MonthlyAddress, MonthlyCPState, MonthlyCPValidity } from '@/types/monthly-project';
import { type MonthlyCPSiteSummary } from '@/services/monthly-cp-pdf-generator';
import {
  documentTemplatesApi,
  resolveCpTemplate,
  subscribeDocumentTemplates,
  type DocumentTemplateMetadata,
} from '@/services/document-templates';
import { generateMonthlyCpByTemplate } from '@/services/cp-template-renderer';
import { toast } from 'sonner';
import {
  legalEntitiesApi, subscribeLegalEntities, toPdfCompany, type LegalEntity,
} from '@/services/legal-entities';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  requestNumber: string;
  title: string;
  client: {
    name: string;
    inn?: string;
    phone?: string;
    email?: string;
  };
  addresses: MonthlyAddress[];
  questionnaire?: QuestionnaireData;
  sites?: ProjectSite[];
  monthlyAmount: number;
  initialState?: MonthlyCPState;
  /** Показать кнопку «Назад: анкета» */
  onBack?: () => void;
  /** Сохранение состояния КП + сформированные PDF */
  onSubmit: (state: MonthlyCPState, pdfs: Array<{ blob: Blob; fileName: string }>) => Promise<void> | void;
  submitLabel?: string;
}

const VALIDITY_LABELS: Record<MonthlyCPValidity, string> = {
  '1m': '1 месяц',
  '3m': '3 месяца',
  custom: 'Свой срок',
};

function fmt(n: number) {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(n);
}

function InfoRow({ label, value, icon }: { label: string; value: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-1">
      <div className="flex items-center gap-1.5 typo-descriptor">{icon}{label}</div>
      <span className="typo-text text-sm font-medium">{value || '—'}</span>
    </div>
  );
}

export function MonthlyCPModal({
  open, onOpenChange, requestNumber, title, client, addresses,
  questionnaire, sites, monthlyAmount, initialState, onBack, onSubmit,
  submitLabel,
}: Props) {
  const [validity, setValidity] = useState<MonthlyCPValidity>(initialState?.validity ?? '1m');
  const [validUntil, setValidUntil] = useState(initialState?.valid_until ?? '');
  const [copies, setCopies] = useState(initialState?.copies ?? 1);
  const [discount, setDiscount] = useState<number | undefined>(initialState?.discount_percent);
  const [increase, setIncrease] = useState<number | undefined>(initialState?.increase_percent);
  const [busy, setBusy] = useState(false);
  const [baseAmount, setBaseAmount] = useState<number>(monthlyAmount || 0);
  const [entities, setEntities] = useState<LegalEntity[]>(() => legalEntitiesApi.list());
  const [templates, setTemplates] = useState<DocumentTemplateMetadata[]>(() => documentTemplatesApi.list());
  const [entityIds, setEntityIds] = useState<string[]>(
    initialState?.legal_entity_ids ?? [legalEntitiesApi.default().id],
  );

  useEffect(() => {
    const unsubscribeEntities = subscribeLegalEntities(() => setEntities(legalEntitiesApi.list()));
    const unsubscribeTemplates = subscribeDocumentTemplates(() => setTemplates(documentTemplatesApi.list()));
    if (open) {
      void legalEntitiesApi.load().catch(() => undefined);
      void documentTemplatesApi.load().catch(() => undefined);
    }
    return () => { unsubscribeEntities(); unsubscribeTemplates(); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setValidity(initialState?.validity ?? '1m');
    setValidUntil(initialState?.valid_until ?? '');
    setCopies(initialState?.copies ?? 1);
    setDiscount(initialState?.discount_percent);
    setIncrease(initialState?.increase_percent);
    setBaseAmount(monthlyAmount || 0);
    setEntityIds(initialState?.legal_entity_ids ?? [legalEntitiesApi.default().id]);
  }, [open, initialState, monthlyAmount]);

  // Список юр. лиц синхронизируем с кол-вом экземпляров КП
  useEffect(() => {
    setEntityIds((prev) => {
      const next = [...prev];
      const fallback = legalEntitiesApi.default().id;
      while (next.length < copies) next.push(fallback);
      return next.slice(0, copies);
    });
  }, [copies]);

  const contacts = useMemo(() => {
    const list: Array<{ full_name: string; position?: string; phone?: string; email?: string; comment?: string }> = [];
    const main = {
      full_name: questionnaire?.full_name || client.name,
      position: 'Основной контакт',
      phone: questionnaire?.contact_phone || client.phone,
      email: questionnaire?.contact_email || client.email,
    };
    if (main.full_name || main.phone || main.email) list.push(main);
    (questionnaire?.contacts ?? []).forEach((c) => {
      if (!c.full_name && !c.phone && !c.email) return;
      list.push(c);
    });
    return list;
  }, [questionnaire, client]);

  // Состав обслуживания по адресам — из анкеты (ТО АПУ / ТО РСПИ)
  const siteSummaries: MonthlyCPSiteSummary[] = useMemo(() => {
    return addresses
      .filter((a) => a.address.trim().length > 0)
      .map((a) => {
        const site = sites?.find((s) => s.address === a.address) ?? sites?.find((s) => s.id === `site-${a.id}`);
        const sd = questionnaire?.sites_data?.find(
          (x) => x.site_id === site?.id || x.site_id === `site-${a.id}`,
        );
        const blocks: MonthlyCPSiteSummary['blocks'] = [];
        if (sd?.to_apu && (sd.to_apu.equipment || sd.to_apu.works?.length)) {
          blocks.push({ label: 'ТО АПУ', equipment: sd.to_apu.equipment, works: sd.to_apu.works ?? [] });
        }
        if (sd?.to_rspi && (sd.to_rspi.equipment || sd.to_rspi.works?.length)) {
          blocks.push({ label: 'ТО РСПИ', equipment: sd.to_rspi.equipment, works: sd.to_rspi.works ?? [] });
        }
        return { address: a.address, blocks };
      });
  }, [addresses, sites, questionnaire]);

  const finalMonthly = useMemo(() => {
    let price = baseAmount || 0;
    if (increase) price += price * (increase / 100);
    if (discount) price -= price * (discount / 100);
    return Math.round(price);
  }, [baseAmount, discount, increase]);

  const validityLabel = validity === 'custom'
    ? (validUntil ? `до ${new Date(validUntil).toLocaleDateString('ru-RU')}` : 'свой срок')
    : VALIDITY_LABELS[validity];

  const computedValidUntil = useMemo(() => {
    if (validity === 'custom') return validUntil || undefined;
    const d = new Date();
    d.setMonth(d.getMonth() + (validity === '3m' ? 3 : 1));
    return d.toISOString().slice(0, 10);
  }, [validity, validUntil]);

  const handleGenerate = async () => {
    setBusy(true);
    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      const pdfs: Array<{ blob: Blob; fileName: string }> = [];
      for (let i = 1; i <= copies; i++) {
        const entity = legalEntitiesApi.get(entityIds[i - 1]) ?? legalEntitiesApi.default();
        const template = resolveCpTemplate(entity, templates);
        const blob = generateMonthlyCpByTemplate(template, {
          requestNumber,
          title,
          clientName: questionnaire?.full_name || client.name,
          clientInn: questionnaire?.inn || client.inn,
          contacts,
          validityLabel,
          validUntil: computedValidUntil,
          sites: siteSummaries,
          monthlyTotal: finalMonthly,
          copyIndex: i,
          copyCount: copies,
          company: toPdfCompany(entity),
          vatNote: entity?.vat_note,
        });
        const suffix = copies > 1 ? `_КП${i}` : '';
        pdfs.push({ blob, fileName: `КП_ТО_${requestNumber}${suffix}_${dateStr}.pdf` });
      }

      const state: MonthlyCPState = {
        generated_at: new Date().toISOString(),
        validity,
        valid_until: computedValidUntil,
        copies,
        legal_entity_ids: entityIds.slice(0, copies),
        template_ids: entityIds.slice(0, copies).map((id) => String(resolveCpTemplate(legalEntitiesApi.get(id) ?? legalEntitiesApi.default(), templates).id)),
        discount_percent: discount,
        increase_percent: increase,
        monthly_total: finalMonthly,
      };

      await onSubmit(state, pdfs);
      pdfs.forEach((p) => window.open(URL.createObjectURL(p.blob), '_blank'));
    } catch (e) {
      console.error('Monthly CP generation failed', e);
      toast.error('Ошибка формирования КП');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calculator size={18} /> Конструктор КП — ТО и каналы
          </DialogTitle>
          <DialogDescription>
            Заявка {requestNumber} — {title}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {/* ── Заказчик ── */}
          <div className="rounded-lg border border-border p-4 space-y-1.5">
            <div className="flex items-center gap-2 mb-2">
              <User size={14} className="text-muted-foreground" />
              <h4 className="typo-section-label">Заказчик</h4>
            </div>
            <InfoRow
              label="ИНН"
              icon={<Hash size={12} />}
              value={
                <div className="flex items-center gap-2">
                  <span className="font-mono">{questionnaire?.inn || client.inn || '—'}</span>
                  {(questionnaire?.inn || client.inn) && (
                    <Badge variant="outline" className="text-[10px] h-5">из анкеты</Badge>
                  )}
                </div>
              }
            />
            <InfoRow label="Организация" value={questionnaire?.full_name || client.name} icon={<User size={12} />} />
            <InfoRow label="Телефон" value={questionnaire?.contact_phone || client.phone} icon={<Phone size={12} />} />
            <InfoRow label="Почта" value={questionnaire?.contact_email || client.email} icon={<Mail size={12} />} />

            <div className="pt-1">
              <div className="flex items-start gap-1.5 typo-descriptor">
                <MapPin size={12} className="mt-0.5 shrink-0" />
                <div className="flex-1 space-y-0.5">
                  {addresses.filter((a) => a.address).map((a, i) => (
                    <div key={a.id} className="typo-text text-sm">
                      <span className="text-muted-foreground mr-1">#{i + 1}</span>{a.address}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {contacts.length > 0 && (
              <div className="pt-2 space-y-1">
                <div className="flex items-center gap-1.5 typo-descriptor"><Users size={12} /> Контакты</div>
                {contacts.map((c, i) => (
                  <div key={i} className="text-sm rounded-md bg-muted/40 px-2.5 py-1.5">
                    <div className="font-medium">{c.full_name || '—'}</div>
                    <div className="typo-descriptor text-xs">
                      {[c.position, c.phone, c.email].filter(Boolean).join(' · ') || '—'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Separator />

          {/* ── Срок действия КП ── */}
          <div className="space-y-2">
            <Label className="typo-descriptor flex items-center gap-1.5">
              <CalendarClock size={12} /> Срок действия КП
            </Label>
            <div className="grid grid-cols-2 gap-3">
              <Select value={validity} onValueChange={(v) => setValidity(v as MonthlyCPValidity)}>
                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1m">1 месяц</SelectItem>
                  <SelectItem value="3m">3 месяца</SelectItem>
                  <SelectItem value="custom">Свой срок</SelectItem>
                </SelectContent>
              </Select>
              {validity === 'custom' && (
                <Input
                  type="date"
                  className="h-9 text-sm"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                />
              )}
            </div>
          </div>

          <Separator />

          {/* ── Состав обслуживания из анкеты ── */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Wrench size={14} className="text-muted-foreground" />
              <h4 className="typo-section-label">Состав обслуживания по адресам</h4>
            </div>
            {siteSummaries.length === 0 && (
              <p className="typo-descriptor text-center py-4 rounded-lg border border-dashed border-border">
                Адреса не заданы
              </p>
            )}
            {siteSummaries.map((s, idx) => (
              <div key={`${s.address}-${idx}`} className="rounded-lg border border-border p-3 space-y-2">
                <div className="flex items-center gap-1.5">
                  <MapPin size={13} className="text-muted-foreground" />
                  <p className="typo-descriptor font-semibold text-foreground">{s.address}</p>
                </div>
                {s.blocks.length === 0 ? (
                  <p className="typo-descriptor text-xs">В анкете не выбраны блоки ТО для этого адреса</p>
                ) : (
                  <div className="space-y-2">
                    {s.blocks.map((b) => (
                      <div key={b.label} className="rounded-md bg-muted/40 p-2.5 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">{b.label}</span>
                          {b.equipment && <Badge variant="secondary" className="text-[11px]">{b.equipment}</Badge>}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {b.works.length > 0
                            ? b.works.map((w) => (
                                <Badge key={w} variant="outline" className="text-[11px] font-normal">{w}</Badge>
                              ))
                            : <span className="typo-descriptor text-xs">Работы не выбраны</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <Separator />

          {/* ── Стоимость ── */}
          <div className="space-y-3">
            <h4 className="typo-section-label">Стоимость обслуживания</h4>
            <div className="space-y-1.5">
              <Label className="typo-descriptor">Сумма за месяц, ₽</Label>
              <Input
                type="number"
                className="h-9 text-sm"
                min={0}
                placeholder="0"
                value={baseAmount || ''}
                onChange={(e) => setBaseAmount(Number(e.target.value) || 0)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="typo-descriptor flex items-center gap-1.5"><Percent size={12} /> Скидка (%)</Label>
                <Input type="number" className="h-9 text-sm" placeholder="0" min={0} max={100}
                  value={discount ?? ''}
                  onChange={(e) => setDiscount(e.target.value ? Number(e.target.value) : undefined)} />
              </div>
              <div className="space-y-1.5">
                <Label className="typo-descriptor flex items-center gap-1.5"><Percent size={12} /> Наценка (%)</Label>
                <Input type="number" className="h-9 text-sm" placeholder="0" min={0}
                  value={increase ?? ''}
                  onChange={(e) => setIncrease(e.target.value ? Number(e.target.value) : undefined)} />
              </div>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-accent/50 border border-accent">
              <span className="font-semibold text-sm">Ежемесячная стоимость</span>
              <span className="text-lg font-bold font-mono text-foreground">{fmt(finalMonthly)} ₽/мес</span>
            </div>
          </div>

          <Separator />

          {/* ── Кол-во КП ── */}
          <div className="space-y-2">
            <Label className="typo-descriptor flex items-center gap-1.5"><Copy size={12} /> Выбор кол-ва КП</Label>
            <Select value={String(copies)} onValueChange={(v) => setCopies(Number(v))}>
              <SelectTrigger className="h-9 text-sm w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 КП</SelectItem>
                <SelectItem value="2">2 КП</SelectItem>
                <SelectItem value="3">3 КП</SelectItem>
              </SelectContent>
            </Select>
            <div className="space-y-2 pt-1">
              <Label className="typo-descriptor flex items-center gap-1.5">
                <Building2 size={12} /> {copies > 1 ? 'Юр. лица для экземпляров КП' : 'Юр. лицо для КП'}
              </Label>
              {Array.from({ length: copies }).map((_, i) => (
                <div key={i} className="flex items-center gap-2">
                  {copies > 1 && (
                    <span className="typo-descriptor text-xs w-12 shrink-0">КП {i + 1}</span>
                  )}
                  <Select
                    value={entityIds[i] ?? legalEntitiesApi.default().id}
                    onValueChange={(v) => setEntityIds((prev) => {
                      const next = [...prev];
                      next[i] = v;
                      return next;
                    })}
                  >
                    <SelectTrigger className="h-9 text-sm flex-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {entities.map((e) => (
                        <SelectItem key={e.id} value={e.id}>
                          {e.name}{e.inn ? ` · ИНН ${e.inn}` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground pl-1">
                    Оформление: {resolveCpTemplate(entities.find((entity) => entity.id === entityIds[i]) ?? legalEntitiesApi.default(), templates).name}
                    {!entities.find((entity) => entity.id === entityIds[i])?.document_template_id && ' (fallback)'}
                  </p>
                </div>
              ))}
              <p className="typo-descriptor text-xs">
                Реквизиты берутся из справочника «Юр. лица и реквизиты».
              </p>
            </div>
          </div>
        </div>

        <DialogFooter className="mt-4 sm:justify-between">
          {onBack ? (
            <Button variant="outline" className="gap-1.5" onClick={onBack} disabled={busy}>
              <ArrowLeft size={14} /> Назад: анкета
            </Button>
          ) : <span />}
          <Button className="gap-1.5" onClick={handleGenerate} disabled={busy}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
            {submitLabel ?? 'Сформировать КП'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
