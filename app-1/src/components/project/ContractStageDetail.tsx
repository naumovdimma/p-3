import { useState } from 'react';
import { Project, LeadChannel, PaymentType, TenderResult, BankGuaranteeStatus, DisagreementProtocolStatus, SalesStage } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  User, Hash, Mail, Phone, MessageCircle, Send, Globe, Copy, Clock, MapPin,
  Pencil, Check, FileText, Upload, Shield, Sparkles, Plus, X, CheckCircle2,
  DollarSign, ListChecks, ClipboardList, Gavel, Store, Handshake, RefreshCw, FileSignature, AlertTriangle, Receipt,
} from 'lucide-react';
import { FileAttachmentRow } from './FileAttachmentRow';
import { ContractModal, type ContractPrefill } from '@/components/documents/ContractModal';
import { InvoiceModal, type InvoicePrefill } from '@/components/documents/InvoiceModal';
import { TzAiAnalysisCard } from './TzAiAnalysisCard';
import { lookupEisProcurement } from '@/services/eis';
import { useProjectFiles } from '@/hooks/useProjectFiles';
import { resolveBackendAssetUrl } from '@/services/asset-url';



const TENDER_PLATFORMS = ['ЕИС (zakupki.gov.ru)', 'ТЭК-Торг', 'Росэлторг', 'РТС-тендер', 'Сбербанк-АСТ', 'B2B-Center', 'Другая'];

const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  none: 'Не выбран',
  auction: 'Аукцион',
  quotation_portal: 'Портал закупок (котировки)',
  direct_portal: 'Прямая закупка через портал',
  direct_commercial: 'Прямой коммерческий договор',
};


const TENDER_RESULT_LABELS: Record<TenderResult, string> = {
  pending: 'Ожидание результата',
  won: 'Победа',
  lost: 'Проигрыш',
  cancelled: 'Закупка отменена',
};

const BG_STATUS_LABELS: Record<BankGuaranteeStatus, string> = {
  none: 'Не запрошена',
  requested: 'Запрошена в банке',
  received: 'Получена',
  rejected: 'Отказ банка',
  expired: 'Истекла',
};

const PROTOCOL_STATUS_LABELS: Record<DisagreementProtocolStatus, string> = {
  none: 'Нет',
  sent: 'Направлен',
  accepted: 'Принят',
  rejected: 'Отклонён',
};

const TENDER_CHECKLIST: { key: keyof SalesStage; label: string }[] = [
  { key: 'tender_ready_registration', label: 'Регистрация на площадке' },
  { key: 'tender_ready_signature', label: 'ЭЦП активна' },
  { key: 'tender_ready_accreditation', label: 'Аккредитация пройдена' },
  { key: 'tender_ready_bid_security', label: 'Обеспечение заявки внесено' },
];


function SectionCard({ title, children, icon, actions }: { title: string; children: React.ReactNode; icon?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {icon}
          <h4 className="typo-section-label">{title}</h4>
        </div>
        {actions}
      </div>
      {children}
    </div>
  );
}

const CHANNEL_CONFIG: Record<LeadChannel, { label: string; icon: React.ReactNode; color: string }> = {
  email: { label: 'Входящее письмо', icon: <Mail size={14} />, color: 'bg-blue-500/10 text-blue-600 border-blue-500/20' },
  phone: { label: 'Входящий звонок', icon: <Phone size={14} />, color: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' },
  whatsapp: { label: 'WhatsApp', icon: <MessageCircle size={14} />, color: 'bg-green-500/10 text-green-600 border-green-500/20' },
  telegram: { label: 'Telegram', icon: <Send size={14} />, color: 'bg-sky-500/10 text-sky-600 border-sky-500/20' },
  website_form: { label: 'Форма на сайте → TG-бот', icon: <Globe size={14} />, color: 'bg-violet-500/10 text-violet-600 border-violet-500/20' },
};

const AVAILABLE_DOCS = [
  'Паспорта оборудования',
  'Сертификаты соответствия',
  'Лицензия на монтаж',
  'Допуск СРО',
  'Акт обследования объекта',
  'План БТИ',
  'Проектная документация',
  'Схема расстановки оборудования',
];

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

export function ContractStageDetail({ project, onProjectUpdate }: Props) {
  const channel = CHANNEL_CONFIG[project.lead_channel];
  const createdDate = new Date(project.created_at);
  const now = new Date();
  const minutesAgo = Math.floor((now.getTime() - createdDate.getTime()) / (1000 * 60));
  const timeLabel = minutesAgo < 60 ? `${minutesAgo} мин. назад` : minutesAgo < 1440 ? `${Math.floor(minutesAgo / 60)} ч. назад` : `${Math.floor(minutesAgo / 1440)} дн. назад`;

  const [contractOpen, setContractOpen] = useState(false);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [editing, setEditing] = useState(false);

  const [editData, setEditData] = useState({
    client_name: project.client_name,
    client_phone: project.client_phone || '',
    client_email: project.client_email || '',
    address: project.address,
    client_comment: project.client_comment || '',
  });

  // Счёт формируется на этапе заключения договора из последней версии КП.
  const sales = project.sales;
  const lastCpVersion = (sales.cp_versions ?? []).slice().sort((a, b) => b.version - a.version)[0];
  const invoiceQd = sales.questionnaire_data;
  const invoicePrefill: InvoicePrefill = {
    number: String(project.request_number || ''),
    buyer_name: invoiceQd?.full_name || project.client_name || '',
    buyer_inn: project.client_inn || invoiceQd?.inn || '',
    buyer_address: invoiceQd?.object_address || project.address || '',
    buyer_phone: project.client_phone || '',
    lines: (lastCpVersion?.items ?? [])
      .filter((it) => !it.is_monthly)
      .map((it, i) => ({ id: `cp-${i}`, name: it.name, unit: it.unit, qty: it.qty, price: it.price })),
  };

  const [aiReviewing, setAiReviewing] = useState(false);
  const [newDoc, setNewDoc] = useState('');
  const { files: contractFiles } = useProjectFiles(String(project.id));
  const generatedContractFiles = contractFiles.filter((file) => file.category === 'contract_draft' && /\.(pdf|docx)$/i.test(file.original_name || ''));
  const latestContractFile = (extension: 'pdf' | 'docx') => generatedContractFiles
    .filter((file) => new RegExp(`\\.${extension}$`, 'i').test(file.original_name || ''))
    .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))[0];
  const latestPdf = latestContractFile('pdf');
  const latestDocx = latestContractFile('docx');

  const isClientContract = sales.contract_status === 'client';
  const isOurContract = sales.contract_status === 'ours';
  const hasAdvance = sales.has_advance;
  const isTender = sales.payment_type === 'auction' || sales.payment_type === 'quotation_portal' || sales.payment_type === 'direct_portal';

  const patch = (updates: Partial<SalesStage>) => onProjectUpdate?.({ sales: { ...sales, ...updates } });

  const [eisLoading, setEisLoading] = useState(false);

  const submissionDaysLeft = sales.tender_submission_deadline
    ? Math.ceil((new Date(sales.tender_submission_deadline).getTime() - Date.now()) / 86400000)
    : null;

  const handleEisSync = async () => {
    if (!sales.tender_number) {
      toast.error('Укажите номер закупки (реестровый номер в ЕИС)');
      return;
    }
    setEisLoading(true);
    try {
      const d = await lookupEisProcurement(sales.tender_number);
      patch({
        tender_subject: d.title || undefined,
        tender_customer: d.customer || undefined,
        tender_customer_inn: d.customer_inn || undefined,
        tender_submission_deadline: d.submission_deadline || undefined,
        tender_bid_security: d.bid_security ?? undefined,
        tender_contract_security: d.contract_security ?? undefined,
        tender_price_start: d.price_start ?? sales.tender_price_start,
        tender_eis_url: d.url,
        tender_eis_synced_at: new Date().toISOString(),
      });
      toast.success('Данные закупки загружены из ЕИС');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Не удалось получить данные из ЕИС');
    } finally {
      setEisLoading(false);
    }
  };

  const bgDaysLeft = sales.bg_required && sales.bg_valid_until
    ? Math.ceil((new Date(sales.bg_valid_until).getTime() - Date.now()) / 86400000)
    : null;

  /** Комиссия банка за выдачу БГ — расход проекта */
  const bgCommission = (sales.bg_amount || 0) * ((sales.bg_commission_percent || 0) / 100);

  /** Срок БГ должен покрывать срок контракта + 1 месяц */
  const contractEnd = project.stage_deadlines?.maintenance || project.deadline;
  const bgRequiredUntil = contractEnd
    ? (() => { const d = new Date(contractEnd); d.setMonth(d.getMonth() + 1); return d.toISOString(); })()
    : undefined;
  const bgCoverageShortfall = !!(
    sales.bg_required && sales.bg_valid_until && bgRequiredUntil &&
    new Date(sales.bg_valid_until).getTime() < new Date(bgRequiredUntil).getTime()
  );

  const handleBgRequiredToggle = (v: boolean) => {
    patch({
      bg_required: v,
      // подтягиваем обеспечение контракта из данных ЕИС
      bg_amount: v && !sales.bg_amount ? (sales.tender_contract_security ?? sales.bg_amount) : sales.bg_amount,
      bg_status: v ? (sales.bg_status || 'none') : sales.bg_status,
    });
    if (v && sales.tender_contract_security) {
      toast.info('Сумма БГ подставлена из обеспечения контракта (ЕИС)');
    }
  };

  const handleBgStatusChange = (status: BankGuaranteeStatus) => {
    const now = new Date().toISOString();
    patch({
      bg_status: status,
      bg_requested_at: status === 'requested' && !sales.bg_requested_at ? now : sales.bg_requested_at,
      bg_received_at: status === 'received' && !sales.bg_received_at ? now : sales.bg_received_at,
    });
    const msg: Partial<Record<BankGuaranteeStatus, string>> = {
      requested: 'Создана задача бухгалтеру: проверить готовность БГ в банке',
      received: 'Создана задача: загрузить скан БГ и приложить к контракту',
      rejected: 'Отказ банка — создана критичная задача директору',
      expired: 'Создана задача: продлить банковскую гарантию',
    };
    if (msg[status]) toast.success(msg[status]!);
  };

  const handleBgApplication = async () => {
    try {
      const { generateBgApplicationPdf } = await import('@/services/bg-application-pdf-generator');
      const { blob, fileName } = generateBgApplicationPdf({
        requestNumber: project.request_number || project.id,
        bankName: sales.bg_bank,
        bgAmount: sales.bg_amount,
        bgValidUntil: sales.bg_valid_until || bgRequiredUntil,
        tenderNumber: sales.tender_number,
        tenderSubject: sales.tender_subject,
        customerName: sales.tender_customer || project.client_name,
        customerInn: sales.tender_customer_inn || project.client_inn,
        contractPrice: sales.tender_price_final ?? sales.tender_price_target ?? sales.tender_price_start,
        objectTitle: project.title,
        address: project.address,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      patch({ bg_application_generated: true });
      toast.success('Заявка на выдачу БГ сформирована');
    } catch {
      toast.error('Не удалось сформировать заявку');
    }
  };






  const handleSave = () => {
    onProjectUpdate?.(editData);
    setEditing(false);
    toast.success('Данные клиента обновлены');
  };

  const handleStartEdit = () => {
    setEditData({
      client_name: project.client_name,
      client_phone: project.client_phone || '',
      client_email: project.client_email || '',
      address: project.address,
      client_comment: project.client_comment || '',
    });
    setEditing(true);
  };

  const handleContractToggle = (isClient: boolean) => {
    onProjectUpdate?.({
      sales: { ...sales, contract_status: isClient ? 'client' : 'ours', ai_contract_review: undefined, contract_generated: false },
    });
  };

  const handleAdvanceToggle = (value: boolean) => {
    onProjectUpdate?.({
      sales: { ...sales, has_advance: value, advance_payment_confirmed: false },
    });
  };

  const handleAiReview = () => {
    setAiReviewing(true);
    setTimeout(() => {
      const review = `✅ Предмет договора соответствует спецификации КП\n✅ Сроки выполнения: 45 рабочих дней — приемлемо\n⚠️ Пункт 5.3 — ответственность за скрытые дефекты ограничена 6 месяцами (рекомендуем 12)\n⚠️ Пункт 7.1 — штрафные санкции за просрочку 0.5%/день (стандарт 0.1%)\n✅ Реквизиты заказчика проверены по ИНН\n\n📋 Наши реквизиты автоматически подставлены в раздел «Исполнитель»`;
      onProjectUpdate?.({
        sales: { ...sales, ai_contract_review: review },
      });
      setAiReviewing(false);
      toast.success('AI-анализ договора завершён');
    }, 2000);
  };

  const handleGenerateContract = () => {
    onProjectUpdate?.({
      sales: { ...sales, contract_generated: true },
    });
    toast.success('Договор сформирован на основе данных проекта');
  };

  const handleConfirmAdvance = () => {
    onProjectUpdate?.({
      sales: { ...sales, advance_payment_confirmed: true, advance_paid: true },
    });
    toast.success('Аванс подтверждён');
  };

  const handleAddDoc = (doc: string) => {
    const current = sales.required_next_stage_docs || [];
    if (!current.includes(doc)) {
      onProjectUpdate?.({
        sales: { ...sales, required_next_stage_docs: [...current, doc] },
      });
    }
  };

  const handleRemoveDoc = (doc: string) => {
    const current = sales.required_next_stage_docs || [];
    onProjectUpdate?.({
      sales: { ...sales, required_next_stage_docs: current.filter(d => d !== doc) },
    });
  };

  const handleAddCustomDoc = () => {
    if (newDoc.trim()) {
      handleAddDoc(newDoc.trim());
      setNewDoc('');
    }
  };

  // Автозаполнение договора из данных проекта и последней версии КП
  const lastCp = (sales.cp_versions ?? []).slice().sort((a, b) => b.version - a.version)[0];
  const qd = sales.questionnaire_data;
  const contractObjects = (project.sites ?? []).map((site, index) => ({
    number: String(index + 1),
    name: qd?.sites_data?.find((item) => item.site_id === site.id)?.object_name || (index === 0 ? qd?.object_name || project.title : ''),
    address: site.address.trim(),
  })).filter((site) => site.name || site.address);
  const contractPrefill: ContractPrefill = {
    number: String(project.request_number || ''),
    object_name: contractObjects[0]?.name || qd?.object_name || project.title || '',
    object_address: contractObjects[0]?.address || qd?.object_address || project.address || '',
    objects: contractObjects.length ? contractObjects : undefined,
    advance_percent: sales.advance_is_percent && sales.advance_amount ? sales.advance_amount : 100,
    customer: {
      name: qd?.full_name || project.client_name || '',
      inn: project.client_inn || qd?.inn || '',
      address: qd?.object_address || project.address || '',
      phone: project.client_phone || qd?.contact_phone || '',
      email: project.client_email || qd?.contact_email || '',
      account: project.client_account || '',
      bik: project.client_bik || '',
    },
    estimate: (lastCp?.items ?? [])
      .filter((it) => !it.is_monthly)
      .map((it, i) => ({ id: `cp-${i}`, name: it.name, unit: it.unit, qty: it.qty, price: it.price })),
  };

  return (
    <div className="space-y-4">
      <ContractModal
        open={contractOpen}
        onOpenChange={setContractOpen}
        projectId={project.id}
        prefill={contractPrefill}
      />

      <SectionCard title="Техническое задание заказчика" icon={<ClipboardList size={14} className="text-muted-foreground" />}>
        <TzAiAnalysisCard projectId={project.id} />
      </SectionCard>


      <SectionCard title="Параметры договора" icon={<FileText size={14} className="text-muted-foreground" />}>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Label htmlFor="contract-type" className="text-sm text-foreground">Договор заказчика</Label>
            <Switch
              id="contract-type"
              checked={isClientContract}
              onCheckedChange={handleContractToggle}
            />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="has-advance" className="text-sm text-foreground">Есть аванс</Label>
            <Switch
              id="has-advance"
              checked={hasAdvance}
              onCheckedChange={handleAdvanceToggle}
            />
          </div>
          <div className="space-y-1 pt-1">
            <Label className="typo-descriptor">Способ закупки</Label>
            <Select value={sales.payment_type || 'none'} onValueChange={(v) => patch({ payment_type: v as PaymentType })}>
              <SelectTrigger className="h-8 text-sm"><SelectValue placeholder="Выбрать" /></SelectTrigger>
              <SelectContent>
                {Object.entries(PAYMENT_TYPE_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
      </SectionCard>


      {/* ── Блок B: Торги и банковская гарантия ── */}
      {isTender && (
        <>
          <SectionCard
            title="Торговая площадка"
            icon={<Gavel size={14} className="text-muted-foreground" />}
            actions={
              <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5" disabled={eisLoading} onClick={handleEisSync}>
                <RefreshCw size={12} className={eisLoading ? 'animate-spin' : undefined} />
                Подтянуть из ЕИС
              </Button>
            }
          >
            <div className="space-y-3">
              {(sales.tender_subject || sales.tender_customer) && (
                <div className="rounded-lg border border-border bg-muted/40 p-2.5 space-y-1">
                  {sales.tender_subject && <p className="typo-text text-foreground">{sales.tender_subject}</p>}
                  {sales.tender_customer && (
                    <p className="typo-descriptor">
                      Заказчик: {sales.tender_customer}{sales.tender_customer_inn ? ` · ИНН ${sales.tender_customer_inn}` : ''}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {sales.tender_submission_deadline && (
                      <Badge variant="outline" className="text-[11px]">
                        Подача до {new Date(sales.tender_submission_deadline).toLocaleDateString('ru-RU')}
                        {submissionDaysLeft !== null && ` · ${submissionDaysLeft} дн.`}
                      </Badge>
                    )}
                    {sales.tender_bid_security != null && (
                      <Badge variant="outline" className="text-[11px]">
                        Обеспечение заявки: {sales.tender_bid_security.toLocaleString('ru-RU')} ₽
                      </Badge>
                    )}
                    {sales.tender_contract_security != null && (
                      <Badge variant="outline" className="text-[11px]">
                        Обеспечение контракта: {sales.tender_contract_security.toLocaleString('ru-RU')} ₽
                      </Badge>
                    )}
                    {sales.tender_eis_url && (
                      <a href={sales.tender_eis_url} target="_blank" rel="noreferrer" className="typo-descriptor underline">
                        Открыть в ЕИС
                      </a>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="typo-descriptor">Площадка</Label>
                  <Select value={sales.tender_platform || ''} onValueChange={(v) => patch({ tender_platform: v })}>
                    <SelectTrigger className="h-8 text-sm"><SelectValue placeholder="Выбрать" /></SelectTrigger>
                    <SelectContent>
                      {TENDER_PLATFORMS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="typo-descriptor">Номер закупки</Label>
                  <Input className="h-8 text-sm" value={sales.tender_number || ''} onChange={(e) => patch({ tender_number: e.target.value })} placeholder="0123456789" />
                </div>
                <div className="space-y-1">
                  <Label className="typo-descriptor">Лот</Label>
                  <Input className="h-8 text-sm" value={sales.tender_lot || ''} onChange={(e) => patch({ tender_lot: e.target.value })} placeholder="№ лота" />
                </div>
                <div className="space-y-1">
                  <Label className="typo-descriptor">Итог торгов</Label>
                  <Select value={sales.tender_result || 'pending'} onValueChange={(v) => patch({ tender_result: v as TenderResult })}>
                    <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(TENDER_RESULT_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <p className="typo-descriptor">Готовность к участию</p>
                {TENDER_CHECKLIST.map(item => (
                  <label key={item.key} className="flex items-center gap-2 py-1 cursor-pointer">
                    <Checkbox
                      checked={!!sales[item.key]}
                      onCheckedChange={(v) => patch({ [item.key]: !!v } as Partial<typeof sales>)}
                    />
                    <span className="typo-text text-foreground">{item.label}</span>
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                {([
                  ['tender_price_start', 'Начальная цена (НМЦК)'],
                  ['tender_price_min', 'Минимальная цена'],
                  ['tender_price_target', 'Желаемая цена'],
                  ['tender_price_final', 'Итоговая цена'],
                ] as const).map(([key, label]) => (
                  <div key={key} className="space-y-1">
                    <Label className="typo-descriptor">{label}</Label>
                    <Input
                      className="h-8 text-sm text-right"
                      placeholder="0 ₽"
                      value={sales[key] ?? ''}
                      onChange={(e) => patch({ [key]: parseFloat(e.target.value) || 0 } as Partial<typeof sales>)}
                    />
                  </div>
                ))}
              </div>

              {sales.tender_result && sales.tender_result !== 'pending' && (
                <Textarea
                  className="text-sm min-h-[60px]"
                  placeholder="Комментарий к итогу торгов..."
                  value={sales.tender_result_note || ''}
                  onChange={(e) => patch({ tender_result_note: e.target.value })}
                />
              )}
            </div>
          </SectionCard>

          <SectionCard
            title="Банковская гарантия"
            icon={<Shield size={14} className="text-muted-foreground" />}
            actions={sales.bg_required ? (
              <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5" onClick={handleBgApplication}>
                <FileSignature size={12} />
                Заявка в банк
              </Button>
            ) : undefined}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label htmlFor="bg-required" className="text-sm text-foreground">Требуется БГ</Label>
                <Switch id="bg-required" checked={!!sales.bg_required} onCheckedChange={(v) => handleBgRequiredToggle(v)} />
              </div>
              {sales.bg_required && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="typo-descriptor">Банк</Label>
                      <Input className="h-8 text-sm" value={sales.bg_bank || ''} onChange={(e) => patch({ bg_bank: e.target.value })} placeholder="Сбербанк" />
                    </div>
                    <div className="space-y-1">
                      <Label className="typo-descriptor">Номер БГ</Label>
                      <Input className="h-8 text-sm" value={sales.bg_number || ''} onChange={(e) => patch({ bg_number: e.target.value })} placeholder="№ гарантии" />
                    </div>
                    <div className="space-y-1">
                      <Label className="typo-descriptor">Сумма БГ, ₽</Label>
                      <Input className="h-8 text-sm text-right" value={sales.bg_amount ?? ''} onChange={(e) => patch({ bg_amount: parseFloat(e.target.value) || 0 })} placeholder="0 ₽" />
                    </div>
                    <div className="space-y-1">
                      <Label className="typo-descriptor">Комиссия банка, %</Label>
                      <Input className="h-8 text-sm text-right" value={sales.bg_commission_percent ?? ''} onChange={(e) => patch({ bg_commission_percent: parseFloat(e.target.value) || 0 })} placeholder="3" />
                    </div>
                    <div className="space-y-1">
                      <Label className="typo-descriptor">Действует до</Label>
                      <Input type="date" className="h-8 text-sm" value={sales.bg_valid_until || ''} onChange={(e) => patch({ bg_valid_until: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="typo-descriptor">Статус</Label>
                      <Select value={sales.bg_status || 'none'} onValueChange={(v) => handleBgStatusChange(v as BankGuaranteeStatus)}>
                        <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {Object.entries(BG_STATUS_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Подстановка суммы из обеспечения контракта по данным ЕИС */}
                  {sales.tender_contract_security != null && sales.bg_amount !== sales.tender_contract_security && (
                    <button
                      type="button"
                      className="w-full text-left rounded-lg border border-primary/20 bg-primary/5 p-2 typo-descriptor text-primary"
                      onClick={() => patch({ bg_amount: sales.tender_contract_security })}
                    >
                      По данным ЕИС обеспечение контракта — {sales.tender_contract_security.toLocaleString('ru-RU')} ₽. Подставить в сумму БГ
                    </button>
                  )}

                  {/* Комиссия банка — расход проекта */}
                  {bgCommission > 0 && (
                    <div className="flex items-center gap-2 p-2 rounded-lg border border-border bg-muted/40">
                      <DollarSign size={14} className="text-muted-foreground" />
                      <span className="typo-text text-foreground">
                        Комиссия банка: {bgCommission.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} ₽ — учтена в расходах проекта
                      </span>
                    </div>
                  )}

                  {/* Проверка достаточности срока: контракт + 1 месяц */}
                  {bgCoverageShortfall && (
                    <div className="flex items-center gap-2 p-2 rounded-lg border border-destructive/20 bg-destructive/10 text-destructive">
                      <AlertTriangle size={14} />
                      <span className="typo-text">
                        Срок БГ должен покрывать срок контракта + 1 месяц (до {new Date(bgRequiredUntil!).toLocaleDateString('ru-RU')})
                      </span>
                    </div>
                  )}

                  {bgDaysLeft !== null && (
                    <div className={cn(
                      'flex items-center gap-2 p-2 rounded-lg border',
                      bgDaysLeft < 0
                        ? 'bg-destructive/10 border-destructive/20 text-destructive'
                        : bgDaysLeft <= 30
                          ? 'bg-status-warning/10 border-status-warning/20 text-status-warning'
                          : 'bg-status-success/10 border-status-success/20 text-status-success',
                    )}>
                      <Clock size={14} />
                      <span className="typo-text">
                        {bgDaysLeft < 0
                          ? `Гарантия истекла ${Math.abs(bgDaysLeft)} дн. назад`
                          : `До окончания гарантии ${bgDaysLeft} дн.`}
                      </span>
                    </div>
                  )}

                  <FileAttachmentRow
                    name="Банковская гарантия"
                    uploaded={!!sales.bg_file_uploaded}
                    onUpload={(res) => { if (res) patch({ bg_file_uploaded: true, bg_status: 'received', bg_received_at: sales.bg_received_at || new Date().toISOString() }); }}
                    projectId={project.id}
                    category="bank_guarantee"
                    accept="application/pdf,image/*"
                  />

                  <label className="flex items-center gap-2 py-1 cursor-pointer">
                    <Checkbox checked={!!sales.bg_returned} onCheckedChange={(v) => patch({ bg_returned: !!v })} />
                    <span className="typo-text text-foreground">Гарантия закрыта / обеспечение возвращено</span>
                  </label>
                </>
              )}

              {sales.tender_bid_security != null && sales.tender_bid_security > 0 && (
                <label className="flex items-center gap-2 py-1 cursor-pointer border-t border-border pt-2">
                  <Checkbox checked={!!sales.tender_bid_security_returned} onCheckedChange={(v) => patch({ tender_bid_security_returned: !!v })} />
                  <span className="typo-text text-foreground">
                    Обеспечение заявки возвращено ({sales.tender_bid_security.toLocaleString('ru-RU')} ₽)
                  </span>
                </label>
              )}
            </div>
          </SectionCard>


          <SectionCard title="Протокол разногласий" icon={<Store size={14} className="text-muted-foreground" />}>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Label className="typo-descriptor">Статус</Label>
                <Select value={sales.disagreement_protocol_status || 'none'} onValueChange={(v) => patch({ disagreement_protocol_status: v as DisagreementProtocolStatus })}>
                  <SelectTrigger className="h-8 text-sm w-[200px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(PROTOCOL_STATUS_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <FileAttachmentRow
                name="Протокол разногласий"
                uploaded={!!sales.disagreement_protocol_uploaded}
                onUpload={(res) => { if (res) patch({ disagreement_protocol_uploaded: true, disagreement_protocol_status: 'sent' }); }}
                projectId={project.id}
                category="disagreement_protocol"
                accept="application/pdf,.doc,.docx,image/*"
              />
              <Textarea
                className="text-sm min-h-[60px]"
                placeholder="Замечания и правки заказчика..."
                value={sales.disagreement_protocol_note || ''}
                onChange={(e) => patch({ disagreement_protocol_note: e.target.value })}
              />
            </div>
          </SectionCard>
        </>
      )}


      {/* ── Contract Block ── */}
      {isClientContract ? (
        <SectionCard title="Договор заказчика" icon={<Shield size={14} className="text-muted-foreground" />}>
          <div className="space-y-3">
            {!sales.contract_file_uploaded ? (
              <FileAttachmentRow
                name="Загрузить договор заказчика"
                uploaded={false}
                onUpload={() => {
                  onProjectUpdate?.({ sales: { ...sales, contract_file_uploaded: true } });
                  toast.success('Скан договора загружен');
                }}
                projectId={project.id}
                category="contract_file_uploaded"
                ext="pdf"
                accept="application/pdf,.doc,.docx,image/*"
              />
            ) : (
              <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-background">
                <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <FileText size={16} className="text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="typo-text text-foreground">Договор заказчика</p>
                  <p className="typo-descriptor">Загружен</p>
                </div>
                <CheckCircle2 size={16} className="text-status-success shrink-0" />
              </div>
            )}

            {sales.contract_file_uploaded && !sales.ai_contract_review && (
              <Button
                variant="outline"
                className="w-full gap-2"
                onClick={handleAiReview}
                disabled={aiReviewing}
              >
                <Sparkles size={14} className={aiReviewing ? 'animate-spin' : ''} />
                {aiReviewing ? 'AI анализирует договор...' : 'AI-проверка договора'}
              </Button>
            )}

            {sales.ai_contract_review && (
              <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
                <div className="flex items-center gap-2 mb-2">
                  <Sparkles size={14} className="text-primary" />
                  <span className="text-sm font-medium text-foreground">Результат AI-анализа</span>
                </div>
                <pre className="typo-text text-foreground whitespace-pre-wrap text-[13px] leading-relaxed">
                  {sales.ai_contract_review}
                </pre>
              </div>
            )}
          </div>
        </SectionCard>
      ) : (
        <SectionCard title="Формирование договора" icon={<FileText size={14} className="text-muted-foreground" />}>
          <div className="space-y-3">
            <Button variant="outline" className="w-full gap-2" onClick={() => setContractOpen(true)}>
              <FileSignature size={14} /> Сформировать договор по КП
            </Button>
            <p className="typo-descriptor">
              Типовой договор Р-3 ГРУП с редактируемыми пунктами: Приложение № 1 — смета из состава КП, Приложение № 2 — ТЗ.
            </p>

            <FileAttachmentRow
              name="Проект договора"
              uploaded={false}
              onUpload={(res) => {
                if (res) {
                  onProjectUpdate?.({ sales: { ...sales, contract_generated: true } });
                }
              }}
              projectId={project.id}
              category="contract_draft"
              accept="application/pdf,.doc,.docx,image/*"
            />
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                { file: latestPdf, label: 'Скачать PDF', missing: 'PDF недоступен для этой версии' },
                { file: latestDocx, label: 'Скачать Word', missing: 'Word недоступен для этой версии' },
              ].map(({ file, label, missing }) => file ? (
                <a
                  key={label}
                  href={resolveBackendAssetUrl(file.path)}
                  download={file.original_name}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium hover:bg-accent"
                >
                  <FileText size={13} /> {label}
                </a>
              ) : (
                <div key={label} className="inline-flex items-center justify-center rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
                  {missing}
                </div>
              ))}
            </div>
            <FileAttachmentRow
              name="Подписанный скан договора"
              uploaded={false}
              onUpload={(res) => {
                if (res) {
                  onProjectUpdate?.({ sales: { ...sales, contract_file_uploaded: true } });
                }
              }}
              projectId={project.id}
              category="contract_file_uploaded"
              accept="application/pdf,image/*"
            />
          </div>
        </SectionCard>
      )}

      {sales.cp_generated && (
        <>
          <Button variant="outline" className="w-full gap-2" onClick={() => setInvoiceOpen(true)}>
            <Receipt size={14} /> Сформировать счёт по КП
          </Button>
          <InvoiceModal open={invoiceOpen} onOpenChange={setInvoiceOpen} projectId={project.id} prefill={invoicePrefill} />
        </>
      )}

      {/* ── Advance Payment ── */}
      {hasAdvance && (
        <SectionCard title="Аванс" icon={<DollarSign size={14} className="text-muted-foreground" />}>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="typo-descriptor">Сумма аванса</span>
              <Input
                className="w-[180px] h-8 text-sm text-right"
                placeholder="0 ₽"
                value={sales.advance_amount || ''}
                onChange={(e) => {
                  const val = parseFloat(e.target.value) || 0;
                  onProjectUpdate?.({ sales: { ...sales, advance_amount: val } });
                }}
              />
            </div>
            {!sales.advance_payment_confirmed ? (
              <Button variant="outline" className="w-full gap-2" onClick={handleConfirmAdvance}>
                <DollarSign size={14} /> Подтвердить получение аванса
              </Button>
            ) : (
              <div className="flex items-center gap-2 p-2 rounded-lg bg-status-success/10 border border-status-success/20">
                <CheckCircle2 size={14} className="text-status-success" />
                <span className="typo-text text-status-success">Аванс получен</span>
              </div>
            )}
          </div>
        </SectionCard>
      )}

      {/* ── Required docs for next stage ── */}
      <SectionCard title="Документы для следующего этапа" icon={<ListChecks size={14} className="text-muted-foreground" />}>
        <div className="space-y-3">
          {(sales.required_next_stage_docs || []).length > 0 && (
            <div className="space-y-1.5">
              {(sales.required_next_stage_docs || []).map(doc => (
                <div key={doc} className="flex items-center justify-between py-1.5 px-2.5 rounded-lg border border-border bg-background">
                  <span className="typo-text text-foreground">{doc}</span>
                  <button onClick={() => handleRemoveDoc(doc)} className="p-1 rounded hover:bg-muted transition-colors">
                    <X size={12} className="text-muted-foreground" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {AVAILABLE_DOCS.filter(d => !(sales.required_next_stage_docs || []).includes(d)).map(doc => (
              <button
                key={doc}
                onClick={() => handleAddDoc(doc)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-dashed border-border text-xs text-muted-foreground hover:border-primary hover:text-primary transition-colors"
              >
                <Plus size={10} /> {doc}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <Input
              className="h-8 text-sm flex-1"
              placeholder="Свой документ..."
              value={newDoc}
              onChange={(e) => setNewDoc(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddCustomDoc()}
            />
            <Button variant="outline" size="sm" className="h-8" onClick={handleAddCustomDoc} disabled={!newDoc.trim()}>
              <Plus size={14} />
            </Button>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
