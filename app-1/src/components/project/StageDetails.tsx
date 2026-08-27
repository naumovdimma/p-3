import React from 'react';
import { Project, SupplierRequest } from '@/types/project';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { filesApi } from '@/services/api';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  CheckCircle2, XCircle, Upload, FileText, Phone as PhoneIcon,
  Package, Calendar, Download, Eye,
  Wifi, Monitor, Camera, Video, Link as LinkIcon, FileCheck,
  Bell, UserCheck, Wrench, Receipt, Warehouse, Truck, ImageIcon,
  ShoppingCart, AlertTriangle, Send, Shield, MessageSquare,
  Plus, Clock, Zap,
} from 'lucide-react';

// Stage detail components are imported directly in WorkspaceTab

/* ── Shared helpers (same as SalesStageDetail) ── */
function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h4 className="typo-section-label mb-3">{title}</h4>
      {children}
    </div>
  );
}

function BoolField({ label, value, icon }: { label: string; value: boolean; icon?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <div className="flex items-center gap-2 typo-descriptor">
        {icon}
        <span>{label}</span>
      </div>
      {value ? (
        <CheckCircle2 size={15} className="text-status-success" />
      ) : (
        <XCircle size={15} className="text-status-error" />
      )}
    </div>
  );
}

const FILE_BASE_URL = (import.meta.env.VITE_API_URL || 'https://backend-lly-crm.ruyou.ru/api').replace(/\/api$/, '');

function resolveFileUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (/^(https?:|blob:)/.test(url)) return url;
  return `${FILE_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}

function DocumentCard({
  name, uploaded, onUpload, onView,
  projectId, category, accept, multiple, onUploaded,
}: {
  name: string; uploaded: boolean; onUpload?: () => void; onView?: () => void;
  projectId?: string; category?: string; accept?: string; multiple?: boolean;
  onUploaded?: (files: { id: string; name: string; url: string }[]) => void;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);
  const [localFiles, setLocalFiles] = React.useState<{ id: string; name: string; url: string }[]>([]);
  const canUpload = !!projectId;

  const handlePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    e.target.value = '';
    if (!list.length || !projectId) return;
    setBusy(true);
    try {
      const results: { id: string; name: string; url: string }[] = [];
      for (const file of list) {
        const res = await filesApi.upload(projectId, file, category || 'other');
        results.push({ id: String(res.id), name: res.name, url: res.url });
      }
      setLocalFiles(results);
      onUploaded?.(results);
      toast.success(list.length > 1 ? `Загружено файлов: ${list.length}` : `${name} загружен`);
    } catch (err) {
      console.error('[DocumentCard] upload failed', err);
      toast.error('Не удалось загрузить файл');
    } finally {
      setBusy(false);
    }
  };

  const openFile = () => {
    const url = resolveFileUrl(localFiles[0]?.url);
    if (url) window.open(url, '_blank', 'noopener');
    else onView?.();
  };

  const hiddenInput = canUpload ? (
    <input
      ref={inputRef}
      type="file"
      className="hidden"
      accept={accept}
      multiple={multiple}
      onChange={handlePick}
    />
  ) : null;

  if (!uploaded && !localFiles.length) {
    return (
      <>
        {hiddenInput}
        <button
          disabled={busy}
          onClick={() => (canUpload ? inputRef.current?.click() : onUpload?.())}
          className="flex items-center gap-3 w-full p-3 rounded-lg border border-dashed border-border bg-muted/30 hover:bg-muted/50 transition-colors text-left disabled:opacity-60"
        >
          <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center shrink-0">
            <Upload size={16} className="text-muted-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="typo-text text-muted-foreground">{name}</p>
            <p className="typo-descriptor">{busy ? 'Загрузка…' : 'Нажмите, чтобы загрузить'}</p>
          </div>
        </button>
      </>
    );
  }

  return (
    <>
      {hiddenInput}
      <div
        onClick={openFile}
        className="flex items-center gap-3 w-full p-3 rounded-lg border border-border bg-background hover:bg-accent/50 transition-colors cursor-pointer"
      >
        <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
          <FileText size={16} className="text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="typo-text text-foreground truncate">{localFiles[0]?.name || name}</p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {canUpload && (
            <Button
              variant="ghost" size="icon" className="h-7 w-7" title="Заменить файл"
              onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }}
            >
              <Upload size={14} className="text-muted-foreground" />
            </Button>
          )}
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={(e) => { e.stopPropagation(); openFile(); }}>
            <Download size={14} className="text-muted-foreground" />
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={(e) => { e.stopPropagation(); openFile(); }}>
            <Eye size={14} className="text-muted-foreground" />
          </Button>
        </div>
      </div>
    </>
  );
}


/* ── Mock suppliers ── */
const MOCK_SUPPLIERS = [
  { id: 's1', name: 'ООО «Пожсервис»', email: 'zakaz@pozhservice.ru', phone: '+7 495 111-22-33' },
  { id: 's2', name: 'ИП Комплект-М', email: 'info@komplekt-m.ru', phone: '+7 495 222-33-44' },
  { id: 's3', name: 'АО «СпецМонтаж»', email: 'supply@specmontazh.ru', phone: '+7 495 333-44-55' },
];

const INVOICE_STATUS_LABEL: Record<SupplierRequest['status'], string> = {
  none: 'Не запрошен',
  requested: 'Счёт запрошен',
  received: 'Счёт получен',
};

/* ── Stage 2: Supply ── */
export function SupplyStageDetail({ project }: { project: Project }) {
  const [supplierListOpen, setSupplierListOpen] = React.useState(false);
  const [requests, setRequests] = React.useState<SupplierRequest[]>(project.supply.supplier_requests);

  const reservedCount = project.supply.equipment_list.filter(eq => eq.reserved).length;
  const totalCount = project.supply.equipment_list.length;
  const allReserved = totalCount > 0 && reservedCount === totalCount;

  const handleRequestInvoice = (supplier: typeof MOCK_SUPPLIERS[0]) => {
    const spec = project.supply.equipment_list.map(eq => `${eq.name} — ${eq.quantity} шт.`).join('\n');
    const newReq: SupplierRequest = {
      id: `sr_${Date.now()}`,
      supplier_name: supplier.name,
      supplier_email: supplier.email,
      status: 'requested',
      requested_at: new Date().toISOString(),
    };
    setRequests(prev => [...prev, newReq]);
    toast.success(`Запрос отправлен: ${supplier.name}`, {
      description: `Спецификация из ${totalCount} позиций отправлена на ${supplier.email}`,
    });
    setSupplierListOpen(false);
  };

  const handleInvoiceUpload = (reqId: string) => {
    setRequests(prev => prev.map(r =>
      r.id === reqId ? { ...r, status: 'received' as const, invoice_file: '/invoice.pdf' } : r
    ));
    toast.success('Счёт загружен', {
      description: 'Задача «Запросить счета» отмечена как выполненная. Уведомление отправлено в бухгалтерию.',
    });
  };

  const handleReserve = (eqId: string) => {
    toast.success('Позиция забронирована за объектом');
  };

  const handlePurchaseRequest = (eqName: string) => {
    toast.info(`Создан запрос на закупку: ${eqName}`);
  };

  return (
    <div className="space-y-4">
      {/* А. Взаимодействие с поставщиками */}
      <SectionCard title="Поставщики">
        {/* Supplier request list */}
        {requests.length > 0 && (
          <div className="space-y-1.5 mb-3">
            {requests.map(req => (
              <div key={req.id} className={cn(
                'flex items-center justify-between py-2 px-2.5 rounded-lg border',
                req.status === 'received'
                  ? 'border-border/50 bg-transparent'
                  : 'border-border bg-card',
              )}>
                <div className="flex items-center gap-2 typo-text min-w-0">
                  <Receipt size={14} className="text-muted-foreground shrink-0" />
                  <span className="text-foreground truncate">{req.supplier_name}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant="outline" className={cn(
                    req.status === 'received'
                      ? 'border-status-success/30 text-status-success bg-status-success/10'
                      : req.status === 'requested'
                        ? 'border-status-warning/30 text-status-warning bg-status-warning/10'
                        : 'border-border text-muted-foreground',
                  )}>
                    {INVOICE_STATUS_LABEL[req.status]}
                  </Badge>
                  {req.status === 'requested' && (
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleInvoiceUpload(req.id)}>
                      <Upload size={14} className="text-muted-foreground" />
                    </Button>
                  )}
                  {req.status === 'received' && req.invoice_file && (
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => toast.info('Просмотр счёта...')}>
                      <Eye size={14} className="text-muted-foreground" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="relative">
          <Button
            variant="outline" size="sm" className="gap-1.5 w-full"
            onClick={() => setSupplierListOpen(!supplierListOpen)}
          >
            <Receipt size={14} /> Запросить счета
          </Button>
          {supplierListOpen && (
            <div className="absolute left-0 right-0 top-full mt-1 z-10 rounded-xl border border-border bg-card shadow-lg p-2 space-y-1">
              <p className="typo-descriptor px-2 py-1">Выберите поставщика</p>
              {MOCK_SUPPLIERS.map(s => (
                <button
                  key={s.id}
                  onClick={() => handleRequestInvoice(s)}
                  className="flex items-center gap-2.5 w-full p-2.5 rounded-lg hover:bg-accent/50 transition-colors text-left"
                >
                  <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center shrink-0">
                    <Package size={14} className="text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="typo-text text-foreground">{s.name}</p>
                    <p className="typo-descriptor">{s.email}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </SectionCard>

      {/* Б. Интеграция со складом */}
      <SectionCard title={`Склад (${reservedCount}/${totalCount} забронировано)`}>
        <div className="space-y-1.5">
          {project.supply.equipment_list.map(eq => {
            const stockOk = eq.stock_available !== null && eq.stock_available >= eq.quantity;
            const stockInsufficient = eq.stock_available !== null && eq.stock_available < eq.quantity;
            const stockUnknown = eq.stock_available === null;

            return (
              <div key={eq.id} className={cn(
                'flex items-center justify-between py-2 px-2.5 rounded-lg border',
                eq.reserved
                  ? 'border-border/50 bg-transparent'
                  : 'border-border bg-card',
              )}>
                <div className="flex items-center gap-2 typo-text min-w-0 flex-1">
                  <Package size={14} className="text-muted-foreground shrink-0" />
                  <span className="text-foreground truncate">{eq.name}</span>
                  <span className="typo-descriptor shrink-0">× {eq.quantity}</span>
                  {!stockUnknown && (
                    <span className={cn('typo-descriptor shrink-0', stockOk ? 'text-status-success' : 'text-status-warning')}>
                      (склад: {eq.stock_available})
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {eq.reserved ? (
                    <Badge variant="outline" className="border-status-success/30 text-status-success bg-status-success/10">
                      Забронировано
                    </Badge>
                  ) : stockOk ? (
                    <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => handleReserve(eq.id)}>
                      <Warehouse size={12} /> Забронировать
                    </Button>
                  ) : stockInsufficient ? (
                    <Button variant="outline" size="sm" className="h-7 text-xs gap-1 border-status-warning/30 text-status-warning hover:text-status-warning" onClick={() => handlePurchaseRequest(eq.name)}>
                      <ShoppingCart size={12} /> Запрос на закупку
                    </Button>
                  ) : (
                    <Badge variant="outline" className="border-border text-muted-foreground">
                      Проверка...
                    </Badge>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {!allReserved && (
          <div className="flex items-center gap-1.5 mt-2 text-status-warning" style={{ fontSize: '13px' }}>
            <AlertTriangle size={13} />
            <span className="typo-descriptor text-status-warning">Бронирование не завершено — переход в «Монтаж» заблокирован</span>
          </div>
        )}
      </SectionCard>

      {/* В. Логистика и фотофиксация */}
      <SectionCard title="Логистика и фотофиксация">
        <div className="flex items-center justify-between py-1.5">
          <div className="flex items-center gap-2 typo-descriptor">
            <Truck size={14} /> Ответственный за доставку
          </div>
          <span className="typo-text">
            {project.supply.logistics_assignee_id ? project.assignees.supply?.name || 'Назначен' : '—'}
          </span>
        </div>
        <div className="mt-2 space-y-2">
          <DocumentCard
            name="Паспорта оборудования (фото)"
            uploaded={project.supply.equipment_list.some(eq => !!eq.passport_photo)}
            projectId={project.id}
            category="equipment_passport"
            accept="image/*,application/pdf"
            multiple
          />
          <DocumentCard
            name="Счета поставщиков (PDF)"
            uploaded={project.supply.supplier_invoices_uploaded}
            projectId={project.id}
            category="supplier_invoice"
            accept="application/pdf,image/*"
            multiple
          />
        </div>
        <div className="mt-3">
          <BoolField label="Оборудование готово к выдаче" value={project.supply.equipment_ready} icon={<CheckCircle2 size={14} />} />
        </div>
      </SectionCard>

      <div className="p-3 rounded-xl bg-muted/50 border border-border">
        <p className="typo-descriptor">
          <span className="font-medium text-foreground">Условие перехода →</span> Переход в «Монтаж» невозможен, пока 100% позиций не забронировано ({reservedCount}/{totalCount}).
        </p>
        {allReserved && (
          <Badge variant="default" className="mt-1.5">✓ Все условия выполнены</Badge>
        )}
      </div>
    </div>
  );
}

/* ── Stage 3: Installation ── */
export function InstallationStageDetail({ project, onProjectUpdate }: { project: Project; onProjectUpdate?: (updates: Partial<Project>) => void }) {
  const impl = project.implementation;
  const installationDate = impl.installation_date ? new Date(impl.installation_date) : null;
  const isOverdue = installationDate && installationDate < new Date() && impl.supervisor_status !== 'approved';

  const photosCount = impl.installation_photos.length;
  const minPhotos = 3;
  const photosOk = photosCount >= minPhotos;

  const photoInputRef = React.useRef<HTMLInputElement>(null);
  const [photosBusy, setPhotosBusy] = React.useState(false);

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    e.target.value = '';
    if (!list.length) return;
    setPhotosBusy(true);
    try {
      const urls: string[] = [];
      for (const file of list) {
        const res = await filesApi.upload(project.id, file, 'installation_photo');
        if (res.url) urls.push(res.url);
      }
      onProjectUpdate?.({
        implementation: { ...impl, installation_photos: [...impl.installation_photos, ...urls] },
      });
      toast.success(`Загружено фото: ${urls.length}`);
    } catch (err) {
      console.error('[InstallationStageDetail] photo upload failed', err);
      toast.error('Не удалось загрузить фото');
    } finally {
      setPhotosBusy(false);
    }
  };


  // Guard conditions for transition
  const guardItems = [
    { label: 'Загрузить план БТИ', done: impl.bti_drawing_uploaded },
    { label: 'Добавить ссылку на видео', done: !!impl.video_fixation_link },
    { label: 'Получить апрув начальника', done: impl.supervisor_status === 'approved' },
    { label: `Загрузить фотоотчёт (мин. ${minPhotos})`, done: photosOk },
    { label: 'Акт завершения монтажа', done: impl.installation_act_uploaded },
  ];
  const allGuardsPassed = guardItems.every(g => g.done);
  const pendingGuards = guardItems.filter(g => !g.done);

  return (
    <div className="space-y-4">
      {/* ── 1. Планирование и Выезд ── */}
      <SectionCard title="Планирование и выезд">
        <div className={cn(
          'rounded-lg p-3 mb-3 border',
          !impl.site_confirmed
            ? 'border-status-warning/40 bg-status-warning-bg'
            : isOverdue
              ? 'border-status-error/40 bg-status-error-bg'
              : 'border-border bg-transparent',
        )}>
          {!impl.site_confirmed && (
            <div className="flex items-center gap-1.5 mb-2 text-status-warning" style={{ fontSize: '13px' }}>
              <Clock size={13} />
              <span className="font-medium">Ожидание подтверждения от объекта</span>
            </div>
          )}
          {isOverdue && impl.site_confirmed && (
            <div className="flex items-center gap-1.5 mb-2 text-status-error" style={{ fontSize: '13px' }}>
              <AlertTriangle size={13} />
              <span className="font-medium">Просрочка — работы не завершены</span>
            </div>
          )}

          <div className="space-y-2.5">
            {/* Engineer select */}
            <div className="flex items-center justify-between">
              <span className="typo-descriptor">Инженер монтажа</span>
              <Select
                value={impl.installation_assignee_id || undefined}
                onValueChange={(v) => {
                  onProjectUpdate?.({ implementation: { ...impl, installation_assignee_id: v } });
                  toast.success('Инженер назначен');
                }}
              >
                <SelectTrigger className="w-[180px] h-8 text-sm">
                  <SelectValue placeholder="Выбрать инженера" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="e3">Дмитрий Козлов</SelectItem>
                  <SelectItem value="e6">Анна Белова</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Date */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 typo-descriptor">
                <Calendar size={14} /> Дата и время монтажа
              </div>
              <Input
                type="datetime-local"
                className="w-[200px] h-8 text-sm"
                value={impl.installation_date ? impl.installation_date.slice(0, 16) : ''}
                onChange={(e) => {
                  onProjectUpdate?.({ implementation: { ...impl, installation_date: e.target.value } });
                }}
              />
            </div>

            {/* Site confirmed toggle */}
            <div className="flex items-center justify-between">
              <span className="typo-descriptor">Согласовано с объектом</span>
              <Switch
                checked={impl.site_confirmed}
                onCheckedChange={(v) => {
                  onProjectUpdate?.({ implementation: { ...impl, site_confirmed: v } });
                  toast.success(v ? 'Объект подтвердил выезд' : 'Подтверждение снято');
                }}
              />
            </div>
          </div>
        </div>

        {/* Quick call button */}
        {project.client_phone && (
          <Button variant="outline" size="sm" className="gap-1.5" asChild>
            <a href={`tel:${project.client_phone}`}>
              <PhoneIcon size={14} /> Позвонить заказчику
            </a>
          </Button>
        )}
      </SectionCard>




      {/* ── 3. Техническая документация и отчёты ── */}
      <SectionCard title="Документация и отчёты">
        <div className="space-y-3">
          {/* BTI Plan */}
          <DocumentCard
            name="План БТИ с трассами"
            uploaded={impl.bti_drawing_uploaded}
            projectId={project.id}
            category="bti_drawing"
            accept="image/*,application/pdf"
            onUploaded={() => onProjectUpdate?.({ implementation: { ...impl, bti_drawing_uploaded: true } })}
          />



          {/* Photo gallery */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 typo-descriptor">
                <Camera size={14} /> Фотоотчёт
              </div>
              <Badge variant={photosOk ? 'default' : 'secondary'}>
                {photosCount} / {minPhotos} мин.
              </Badge>
            </div>
            <input
              ref={photoInputRef}
              type="file"
              className="hidden"
              accept="image/*"
              multiple
              onChange={handlePhotoPick}
            />
            {photosCount > 0 ? (
              <div className="grid grid-cols-4 gap-1.5">
                {impl.installation_photos.map((p, i) => {
                  const src = resolveFileUrl(p);
                  return (
                    <a
                      key={i}
                      href={src}
                      target="_blank"
                      rel="noreferrer"
                      className="aspect-square rounded-lg bg-muted border border-border flex items-center justify-center overflow-hidden"
                    >
                      {src ? (
                        <img src={src} alt={`Фото монтажа ${i + 1}`} loading="lazy" className="w-full h-full object-cover" />
                      ) : (
                        <ImageIcon size={16} className="text-muted-foreground" />
                      )}
                    </a>
                  );
                })}
                <button
                  disabled={photosBusy}
                  onClick={() => photoInputRef.current?.click()}
                  className="aspect-square rounded-lg border border-dashed border-border bg-muted/30 flex items-center justify-center hover:bg-muted/50 transition-colors disabled:opacity-60"
                >
                  <Plus size={16} className="text-muted-foreground" />
                </button>
              </div>
            ) : (
              <Button
                variant="outline" size="sm" className="gap-1.5 w-full"
                disabled={photosBusy}
                onClick={() => photoInputRef.current?.click()}
              >
                <Upload size={14} /> {photosBusy ? 'Загрузка…' : 'Загрузить фотоотчёт'}
              </Button>
            )}

            {!photosOk && photosCount > 0 && (
              <p className="typo-descriptor text-status-warning mt-1" style={{ fontSize: '12px' }}>
                Необходимо минимум {minPhotos} фото для закрытия этапа
              </p>
            )}
          </div>

          {/* Video link */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 typo-descriptor">
              <Video size={14} /> Видеофиксация
            </div>
            {impl.video_fixation_link ? (
              <a href={impl.video_fixation_link} target="_blank" rel="noreferrer"
                className="flex items-center gap-1 text-primary hover:underline" style={{ fontSize: '14px' }}>
                <LinkIcon size={14} /> Ссылка
              </a>
            ) : (
              <Input
                className="w-[200px] h-8 text-sm"
                placeholder="https://..."
                onChange={(e) => {
                  if (e.target.value.startsWith('http')) {
                    onProjectUpdate?.({ implementation: { ...impl, video_fixation_link: e.target.value } });
                  }
                }}
                onBlur={(e) => {
                  if (e.target.value && e.target.value.startsWith('http')) {
                    toast.success('Ссылка на видео сохранена');
                  }
                }}
              />
            )}
          </div>
        </div>
      </SectionCard>

      {/* ── 4. Завершение и контроль качества ── */}
      <SectionCard title="Завершение и контроль качества">
        <div className="space-y-3">
          {/* Supervisor check */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 typo-descriptor">
              <Shield size={14} /> Проверка начальником отдела
            </div>
            <Badge variant={
              impl.supervisor_status === 'approved' ? 'default'
              : impl.supervisor_status === 'rejected' ? 'destructive'
              : 'secondary'
            }>
              {impl.supervisor_status === 'approved' ? 'Одобрено'
                : impl.supervisor_status === 'rejected' ? 'Отклонено'
                : 'Ожидание'}
            </Badge>
          </div>

          {/* Remarks - only when rejected */}
          {impl.supervisor_status === 'rejected' && (
            <div>
              <div className="flex items-center gap-2 typo-descriptor mb-1.5">
                <MessageSquare size={14} /> Замечания
              </div>
              <Textarea
                className="min-h-[60px] resize-none text-sm"
                value={impl.supervisor_remarks}
                placeholder="Замечания от начальника отдела..."
                readOnly
              />
            </div>
          )}

          {/* Generate act */}
          <DocumentCard
            name="Акт завершения монтажа"
            uploaded={impl.installation_act_uploaded}
            projectId={project.id}
            category="installation_act"
            accept="application/pdf,image/*"
            onUploaded={() => onProjectUpdate?.({ implementation: { ...impl, installation_act_uploaded: true } })}
          />

          {!impl.installation_act_uploaded && impl.supervisor_status === 'approved' && (
            <Button variant="outline" size="sm" className="gap-1.5 w-full">
              <FileCheck size={14} /> Сгенерировать акт завершения
            </Button>
          )}
        </div>
      </SectionCard>

      {/* ── Guard block ── */}
      <div className={cn(
        'p-3 rounded-xl border',
        allGuardsPassed
          ? 'bg-status-success-bg border-status-success/20'
          : 'bg-muted/50 border-border',
      )}>
        {allGuardsPassed ? (
          <Badge variant="default">✓ Все условия выполнены — переход в «Пусконаладка» доступен</Badge>
        ) : (
          <>
            <p className="typo-descriptor mb-2">
              <span className="font-medium text-foreground">Для перехода в «Пусконаладка» необходимо:</span>
            </p>
            <ul className="space-y-1">
              {pendingGuards.map((g, i) => (
                <li key={i} className="flex items-center gap-2 typo-descriptor text-status-warning" style={{ fontSize: '13px' }}>
                  <XCircle size={12} /> {g.label}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

/* ── Stage: Сдача 112 ── */
export function HandoverStageDetail({ project, onProjectUpdate }: { project: Project; onProjectUpdate?: (updates: Partial<Project>) => void }) {
  const ho = project.handover;
  const submissionDate = ho.submission_112_date ? new Date(ho.submission_112_date) : null;
  const now = new Date();
  const daysSinceSubmission = submissionDate ? Math.floor((now.getTime() - submissionDate.getTime()) / (1000 * 60 * 60 * 24)) : 0;
  const isOverdue = submissionDate && daysSinceSubmission > 3 && ho.submission_112_status !== 'approved';

  const mediaInputRef = React.useRef<HTMLInputElement>(null);
  const [mediaBusy, setMediaBusy] = React.useState(false);

  const handleMediaPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    e.target.value = '';
    if (!list.length) return;
    setMediaBusy(true);
    try {
      const urls: string[] = [];
      for (const file of list) {
        const res = await filesApi.upload(project.id, file, 'handover_media');
        if (res.url) urls.push(res.url);
      }
      onProjectUpdate?.({ handover: { ...ho, handover_media: [...ho.handover_media, ...urls] as typeof ho.handover_media } });
      toast.success(`Загружено файлов: ${urls.length}`);
    } catch (err) {
      console.error('[HandoverStageDetail] media upload failed', err);
      toast.error('Не удалось загрузить файлы');
    } finally {
      setMediaBusy(false);
    }
  };


  const STEPS = [
    { key: 'submitted', label: 'Заявка подана' },
    { key: 'review', label: 'Рассмотрение' },
    { key: 'site_visit', label: 'Назначен выезд' },
    { key: 'signal_check', label: 'Проверка сигнала' },
  ] as const;
  const currentStepIdx = STEPS.findIndex(s => s.key === ho.submission_112_step);

  const guardItems = [
    { label: 'Загрузить протокол прохождения сигнала', done: ho.signal_act_uploaded },
    { label: 'Подтвердить присутствие заказчика', done: ho.client_present },
  ];
  const allGuardsPassed = guardItems.every(g => g.done);
  const pendingGuards = guardItems.filter(g => !g.done);

  return (
    <div className="space-y-4">
      {/* ── 1. Мониторинговый центр (112) ── */}
      <SectionCard title="Мониторинговый центр (112)">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 typo-descriptor"><FileText size={14} /> Номер заявки</div>
            <Input className="w-[180px] h-8 text-sm font-mono" placeholder="112-XXXX-XXXX"
              value={ho.application_number || ''} onChange={(e) => onProjectUpdate?.({ handover: { ...ho, application_number: e.target.value } })} />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 typo-descriptor"><Calendar size={14} /> Дата подачи</div>
            <div className="flex items-center gap-2">
              <Input type="date" className={cn('w-[160px] h-8 text-sm', isOverdue && 'border-status-warning text-status-warning')}
                value={ho.submission_112_date ? ho.submission_112_date.slice(0, 10) : ''}
                onChange={(e) => onProjectUpdate?.({ handover: { ...ho, submission_112_date: e.target.value } })} />
              {isOverdue && <span className="text-status-warning" style={{ fontSize: '12px' }}>{daysSinceSubmission} дн.</span>}
            </div>
          </div>

          {isOverdue && (
            <div className="flex items-center gap-1.5 p-2 rounded-lg bg-status-warning-bg border border-status-warning/30 text-status-warning" style={{ fontSize: '13px' }}>
              <AlertTriangle size={13} /><span>Прошло более 3 рабочих дней — свяжитесь с мониторинговым центром</span>
            </div>
          )}

          <div className="pt-2 border-t border-border">
            <p className="typo-descriptor mb-2">Статус обработки</p>
            <div className="flex items-center gap-1">
              {STEPS.map((step, i) => {
                const isActive = i === currentStepIdx;
                const isDone = i < currentStepIdx || ho.submission_112_status === 'approved';
                return (
                  <React.Fragment key={step.key}>
                    {i > 0 && <div className={cn('flex-1 h-0.5 rounded-full', isDone ? 'bg-primary' : 'bg-border')} />}
                    <button onClick={() => {
                      onProjectUpdate?.({ handover: { ...ho, submission_112_step: step.key, ...(step.key === 'signal_check' ? { submission_112_status: 'approved' as const } : {}) } });
                    }} className={cn(
                      'flex items-center justify-center w-7 h-7 rounded-full border-2 text-xs font-medium transition-colors shrink-0',
                      isDone ? 'bg-primary border-primary text-primary-foreground' : isActive ? 'border-primary text-primary bg-primary/10' : 'border-border text-muted-foreground bg-transparent',
                    )}>
                      {isDone ? <CheckCircle2 size={14} /> : i + 1}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
            <div className="flex justify-between mt-1">
              {STEPS.map(step => (
                <span key={step.key} className="typo-descriptor text-center" style={{ fontSize: '10px', maxWidth: '70px' }}>{step.label}</span>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-border">
            <DocumentCard name="Протокол прохождения сигнала" uploaded={ho.signal_act_uploaded}
              projectId={project.id} category="signal_protocol" accept="application/pdf,image/*"
              onUploaded={() => onProjectUpdate?.({ handover: { ...ho, signal_act_uploaded: true, signal_confirmed: true } })} />
          </div>

          {ho.submission_112_status !== 'approved' && ho.submission_112_status !== 'not_submitted' && (
            <Button variant="outline" size="sm" className="gap-1.5 w-full" onClick={() => toast.info('Запрос статуса отправлен')}>
              <Bell size={14} /> Запросить статус
            </Button>
          )}
          {ho.submission_112_status === 'not_submitted' && (
            <Button variant="outline" size="sm" className="gap-1.5 w-full" onClick={() => {
              onProjectUpdate?.({ handover: { ...ho, submission_112_status: 'pending', submission_112_date: new Date().toISOString().slice(0, 10), submission_112_step: 'submitted' } });
              toast.success('Заявка подана в мониторинговый центр 112');
            }}>
              <Send size={14} /> Подать заявку в 112
            </Button>
          )}
        </div>
      </SectionCard>

      {/* ── 2. Приёмка ── */}
      <SectionCard title="Приёмка">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 typo-descriptor"><UserCheck size={14} /> Присутствие заказчика</div>
            <Switch checked={ho.client_present} onCheckedChange={(v) => {
              onProjectUpdate?.({ handover: { ...ho, client_present: v } });
              if (v) toast.success('Присутствие заказчика подтверждено');
            }} />
          </div>
          {!ho.client_present && (
            <div className="flex items-center gap-1.5 p-2 rounded-lg bg-status-warning-bg border border-status-warning/30 text-status-warning" style={{ fontSize: '13px' }}>
              <AlertTriangle size={13} /><span>Сдача объекта без заказчика несёт юридические риски</span>
            </div>
          )}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 typo-descriptor"><Camera size={14} /> Фото/видео сдачи</div>
              <Badge variant={ho.handover_media.length > 0 ? 'default' : 'secondary'}>{ho.handover_media.length} файлов</Badge>
            </div>
            <input ref={mediaInputRef} type="file" className="hidden" accept="image/*,video/*" multiple onChange={handleMediaPick} />
            {ho.handover_media.length > 0 ? (
              <div className="grid grid-cols-4 gap-1.5">
                {ho.handover_media.map((m, i) => {
                  const src = resolveFileUrl(typeof m === 'string' ? m : undefined);
                  return (
                    <a key={i} href={src} target="_blank" rel="noreferrer" className="aspect-square rounded-lg bg-muted border border-border flex items-center justify-center overflow-hidden">
                      {src && !/\.(mp4|mov|avi|webm)$/i.test(src) ? (
                        <img src={src} alt={`Медиа сдачи ${i + 1}`} loading="lazy" className="w-full h-full object-cover" />
                      ) : (
                        <ImageIcon size={16} className="text-muted-foreground" />
                      )}
                    </a>
                  );
                })}
                <button disabled={mediaBusy} onClick={() => mediaInputRef.current?.click()} className="aspect-square rounded-lg border border-dashed border-border bg-muted/30 flex items-center justify-center hover:bg-muted/50 transition-colors disabled:opacity-60">
                  <Plus size={16} className="text-muted-foreground" />
                </button>
              </div>
            ) : (
              <Button variant="outline" size="sm" className="gap-1.5 w-full" disabled={mediaBusy} onClick={() => mediaInputRef.current?.click()}>
                <Upload size={14} /> {mediaBusy ? 'Загрузка…' : 'Загрузить фото/видео сдачи'}
              </Button>
            )}
          </div>
        </div>
      </SectionCard>

      {/* Guard block */}
      <div className={cn('p-3 rounded-xl border', allGuardsPassed ? 'bg-status-success-bg border-status-success/20' : 'bg-muted/50 border-border')}>
        {allGuardsPassed ? (
          <Badge variant="default">✓ Все условия выполнены — переход в «Документооборот» доступен</Badge>
        ) : (
          <>
            <p className="typo-descriptor mb-2"><span className="font-medium text-foreground">Для перехода в «Документооборот» необходимо:</span></p>
            <ul className="space-y-1">
              {pendingGuards.map((g, i) => (
                <li key={i} className="flex items-center gap-2 typo-descriptor text-status-warning" style={{ fontSize: '13px' }}>
                  <XCircle size={12} /> {g.label}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

/* ── Stage 5: Maintenance ── */
export function MaintenanceStageDetail({ project, onProjectUpdate }: { project: Project; onProjectUpdate?: (updates: Partial<Project>) => void }) {
  const mt = project.maintenance;
  const impl = project.implementation;
  const debtMonths = mt.payment_history.filter(p => p.status === 'debt').length;

  const STATUS_LABEL: Record<string, string> = { active: 'На обслуживании', suspended: 'Приостановлено', emergency: 'Авария' };
  const STATUS_COLOR: Record<string, string> = {
    active: 'border-status-success/30 text-status-success bg-status-success/10',
    suspended: 'border-status-warning/30 text-status-warning bg-status-warning/10',
    emergency: 'border-status-error/30 text-status-error bg-status-error/10',
  };
  const MONITOR_COLOR: Record<string, string> = {
    online: 'border-status-success/30 text-status-success bg-status-success/10',
    offline: 'border-status-error/30 text-status-error bg-status-error/10',
  };
  const REQ_STATUS_LABEL: Record<string, string> = { new: 'Новая', assigned: 'Назначена', in_progress: 'В работе', completed: 'Выполнена' };

  return (
    <div className="space-y-4">
      {/* ── 1. Статус объекта и мониторинг ── */}
      <SectionCard title="Статус объекта и мониторинг">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="typo-descriptor">Текущий статус</span>
            <Select
              value={mt.status}
              onValueChange={(v) => {
                onProjectUpdate?.({ maintenance: { ...mt, status: v as any } });
                toast.success(`Статус ТО: ${STATUS_LABEL[v]}`);
              }}
            >
              <SelectTrigger className="w-[180px] h-8 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">На обслуживании</SelectItem>
                <SelectItem value="suspended">Приостановлено</SelectItem>
                <SelectItem value="emergency">Авария</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between">
            <span className="typo-descriptor">Тип договора</span>
            <Badge variant="outline">
              {mt.contract_type === 'warranty' ? 'Гарантийное' : 'Платное ТО'}
            </Badge>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 typo-descriptor">
              <Shield size={14} /> Связь с 112
            </div>
            <Badge variant="outline" className={MONITOR_COLOR[mt.monitoring_connection]}>
              {mt.monitoring_connection === 'online' ? 'Online' : 'Offline'}
            </Badge>
          </div>
          {mt.monitoring_connection === 'offline' && (
            <div className="flex items-center gap-1.5 p-2 rounded-lg bg-status-error-bg border border-status-error/30 text-status-error" style={{ fontSize: '13px' }}>
              <AlertTriangle size={13} />
              <span>Потеряна связь со станцией мониторинга — требуется проверка</span>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-border">
            <div className="flex items-center gap-2 typo-descriptor">
              <Calendar size={14} /> Последний выезд
            </div>
            <span className="typo-text">
              {mt.last_service_date ? new Date(mt.last_service_date).toLocaleDateString('ru-RU') : '—'}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 typo-descriptor">
              <Calendar size={14} /> Следующее ТО
            </div>
            <span className={cn('typo-text', mt.next_service_date && new Date(mt.next_service_date) <= new Date(Date.now() + 7 * 86400000) && 'text-status-warning font-medium')}>
              {mt.next_service_date ? new Date(mt.next_service_date).toLocaleDateString('ru-RU') : '—'}
            </span>
          </div>
        </div>
      </SectionCard>

      {/* ── 2. Финансовый контроль ── */}
      <SectionCard title="Финансовый контроль и канал связи">
        <div className="space-y-3">
          {/* Engineer */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 typo-descriptor">
              <Wrench size={14} /> Инженер ТО
            </div>
            <Select
              value={mt.maintenance_engineer_id || undefined}
              onValueChange={(v) => {
                onProjectUpdate?.({ maintenance: { ...mt, maintenance_engineer_id: v } });
                toast.success('Инженер ТО назначен');
              }}
            >
              <SelectTrigger className="w-[180px] h-8 text-sm">
                <SelectValue placeholder="Назначить" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="e3">Дмитрий Козлов</SelectItem>
                <SelectItem value="e6">Анна Белова</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Fees */}
          <div className="flex items-center justify-between">
            <span className="typo-descriptor">Абонентская плата (ТО)</span>
            <Input
              type="number"
              className="w-[130px] h-8 text-sm text-right"
              placeholder="0 ₽"
              value={mt.monthly_fee || ''}
              onChange={(e) => onProjectUpdate?.({ maintenance: { ...mt, monthly_fee: Number(e.target.value) } })}
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="typo-descriptor">Оплата канала связи</span>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                className="w-[100px] h-8 text-sm text-right"
                placeholder="0 ₽"
                value={mt.communication_fee || ''}
                onChange={(e) => onProjectUpdate?.({ maintenance: { ...mt, communication_fee: Number(e.target.value) } })}
              />
              <Select
                value={mt.communication_payer}
                onValueChange={(v) => onProjectUpdate?.({ maintenance: { ...mt, communication_payer: v as any } })}
              >
                <SelectTrigger className="w-[120px] h-8 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="client">Заказчик</SelectItem>
                  <SelectItem value="us">Мы</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Billing toggle */}
          <div className="flex items-center justify-between pt-2 border-t border-border">
            <span className="typo-descriptor">Ежемесячное выставление счетов</span>
            <Switch
              checked={mt.monthly_billing_active}
              onCheckedChange={(v) => {
                onProjectUpdate?.({ maintenance: { ...mt, monthly_billing_active: v } });
                toast.success(v ? 'Автоматическое выставление включено' : 'Автоматическое выставление отключено');
              }}
            />
          </div>

          {/* Payment history */}
          {mt.payment_history.length > 0 && (
            <div className="pt-2 border-t border-border">
              <p className="typo-descriptor mb-2">График платежей</p>
              <div className="space-y-1">
                {mt.payment_history.map(p => (
                  <div key={p.id} className="flex items-center justify-between py-1.5 px-2 rounded-lg border border-border">
                    <span className="typo-text">{p.month}</span>
                    <div className="flex items-center gap-2">
                      <span className="typo-text">{p.amount.toLocaleString('ru-RU')} ₽</span>
                      <Badge variant="outline" className={p.status === 'paid'
                        ? 'border-status-success/30 text-status-success bg-status-success/10'
                        : 'border-status-error/30 text-status-error bg-status-error/10'
                      }>
                        {p.status === 'paid' ? 'Оплачено' : 'Долг'}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {debtMonths >= 2 && (
            <div className="flex items-center gap-1.5 p-2 rounded-lg bg-status-error-bg border border-status-error/30 text-status-error" style={{ fontSize: '13px' }}>
              <AlertTriangle size={13} />
              <span>Задолженность {debtMonths} мес. — статус ТО будет изменён на «Приостановлено»</span>
            </div>
          )}

          <Button variant="outline" size="sm" className="gap-1.5 w-full" onClick={() => {
            toast.success('Счёт за текущий месяц сформирован');
          }}>
            <Receipt size={14} /> Выставить счёт за месяц
          </Button>
        </div>
      </SectionCard>

      {/* ── 3. Журнал сервисных заявок ── */}
      <SectionCard title={`Сервисные заявки (${mt.service_requests.length})`}>
        {mt.service_requests.length === 0 ? (
          <p className="typo-descriptor italic py-2">Нет сервисных заявок</p>
        ) : (
          <div className="space-y-1.5">
            {mt.service_requests.map(req => (
              <div key={req.id} className={cn(
                'p-2.5 rounded-lg border',
                req.status === 'completed' ? 'border-border/50 bg-transparent' : 'border-border bg-card',
              )}>
                <div className="flex items-center justify-between mb-1">
                  <span className="typo-descriptor">{new Date(req.date).toLocaleDateString('ru-RU')}</span>
                  <div className="flex items-center gap-2">
                    <span className="typo-descriptor">{req.engineer_name}</span>
                    <Badge variant="outline" className={
                      req.status === 'completed'
                        ? 'border-status-success/30 text-status-success bg-status-success/10'
                        : req.status === 'in_progress'
                          ? 'border-primary/30 text-primary bg-primary/10'
                          : 'border-border text-muted-foreground'
                    }>
                      {REQ_STATUS_LABEL[req.status]}
                    </Badge>
                  </div>
                </div>
                <p className="typo-text">{req.reason}</p>
                {req.act_uploaded && (
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <FileCheck size={12} className="text-status-success" />
                    <span className="typo-descriptor text-status-success">Акт ТО загружен</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <Button variant="outline" size="sm" className="mt-2 gap-1.5 w-full" onClick={() => toast.info('Форма создания заявки на ремонт...')}>
          <Plus size={14} /> Создать заявку на ремонт
        </Button>
      </SectionCard>

      {/* ── History of visits (logs) ── */}
      <SectionCard title={`История выездов (${mt.logs.length})`}>
        {mt.logs.length === 0 ? (
          <p className="typo-descriptor italic py-2">Нет записей о выездах</p>
        ) : (
          <div className="space-y-1.5">
            {mt.logs.map(log => (
              <div key={log.id} className="p-2.5 rounded-lg border border-border bg-card">
                <div className="flex items-center justify-between mb-1">
                  <span className="typo-descriptor">{new Date(log.date).toLocaleDateString('ru-RU')}</span>
                  <span className="typo-descriptor">{log.engineer_name}</span>
                </div>
                <p className="typo-text">{log.description}</p>
              </div>
            ))}
          </div>
        )}
        <Button variant="outline" size="sm" className="mt-2 gap-1.5 w-full" onClick={() => toast.info('Добавление записи о выезде...')}>
          <FileCheck size={14} /> Добавить запись
        </Button>
      </SectionCard>

      {/* ── 4. Технический паспорт объекта (Read-only) ── */}
      <SectionCard title="Технический паспорт объекта">
        <div className="space-y-2 opacity-80">
          <div className="flex items-center justify-between py-1.5">
            <div className="flex items-center gap-2 typo-descriptor">
              <Wifi size={14} /> IP-адрес
            </div>
            <span className="typo-text font-mono text-sm">{impl.ip_address || '—'}</span>
          </div>
          <div className="flex items-center justify-between py-1.5">
            <div className="flex items-center gap-2 typo-descriptor">
              <Monitor size={14} /> Тип связи
            </div>
            <span className="typo-text">{impl.channel_type === 'internet' ? 'Интернет' : 'SIM-карта'}</span>
          </div>
          {impl.channel_type === 'sim' && impl.sim_number && (
            <div className="flex items-center justify-between py-1.5">
              <span className="typo-descriptor">Номер SIM</span>
              <span className="typo-text font-mono text-sm">{impl.sim_number}</span>
            </div>
          )}
          <div className="flex items-center justify-between py-1.5">
            <span className="typo-descriptor">Статус провайдера</span>
            <Badge variant="outline" className={impl.isp_status === 'active' ? 'border-status-success/30 text-status-success bg-status-success/10' : 'border-border text-muted-foreground'}>
              {impl.isp_status === 'active' ? 'Active' : impl.isp_status === 'pending' ? 'Pending' : 'Inactive'}
            </Badge>
          </div>

          <div className="pt-2 border-t border-border">
            <div className="flex items-center justify-between py-1.5">
              <div className="flex items-center gap-2 typo-descriptor">
                <FileText size={14} /> Схема трасс (БТИ)
              </div>
              {impl.bti_drawing_uploaded ? (
                <Button variant="ghost" size="sm" className="h-7 gap-1.5" onClick={() => toast.info('Просмотр плана БТИ...')}>
                  <Eye size={14} /> Открыть
                </Button>
              ) : (
                <span className="typo-descriptor">Не загружен</span>
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-border">
            <p className="typo-descriptor mb-1.5">Установленное оборудование</p>
            <div className="space-y-1">
              {project.supply.equipment_list.filter(eq => eq.reserved).map(eq => (
                <div key={eq.id} className="flex items-center justify-between py-1 px-2 rounded bg-muted/50">
                  <span className="typo-text">{eq.name}</span>
                  <span className="typo-descriptor">× {eq.quantity}</span>
                </div>
              ))}
            </div>
          </div>

          <p className="typo-descriptor italic mt-2 text-muted-foreground">
            Данные доступны только для чтения
          </p>
        </div>
      </SectionCard>
    </div>
  );
}
