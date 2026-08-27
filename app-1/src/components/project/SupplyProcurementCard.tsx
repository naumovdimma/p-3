import { useMemo, useState } from 'react';
import {
  Project, SupplierOffer, SupplierOfferStatus, SUPPLIER_OFFER_STATUS_LABELS,
} from '@/types/project';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  ShoppingCart, Plus, Trash2, Truck, Wallet, PackageCheck, Trophy, AlertTriangle, Check,
  FileDown, Loader2, BellRing,
} from 'lucide-react';
import { FileAttachmentRow } from './FileAttachmentRow';
import { tasksApi } from '@/services/api-extended';
import { filesApi } from '@/services/api';
import {
  generateSupplierClaimPdf, type SupplierClaimKind,
} from '@/services/supplier-claim-pdf-generator';


interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

const STATUS_STYLES: Record<SupplierOfferStatus, string> = {
  requested: 'border-border text-muted-foreground bg-muted/40',
  received: 'border-primary/30 text-primary bg-primary/10',
  selected: 'border-status-success/30 text-status-success bg-status-success/10',
  rejected: 'border-status-danger/30 text-status-danger bg-status-danger/10',
};

function formatRub(v?: number) {
  if (v === undefined || v === null || Number.isNaN(v)) return '—';
  return `${v.toLocaleString('ru-RU')} ₽`;
}

function daysBetween(from: Date, to: Date) {
  return Math.ceil((to.getTime() - from.getTime()) / 86400000);
}

export function SupplyProcurementCard({ project, onProjectUpdate }: Props) {
  const supply = project.supply;
  const offers = supply.supplier_offers ?? [];
  const [newName, setNewName] = useState('');

  const selected = offers.find(o => o.status === 'selected');
  const received = offers.filter(o => o.status === 'received' || o.status === 'selected');
  const best = useMemo(() => {
    const withAmount = received.filter(o => typeof o.amount === 'number' && o.amount! > 0);
    if (withAmount.length === 0) return undefined;
    return withAmount.reduce((min, o) => (o.amount! < min.amount! ? o : min), withAmount[0]);
  }, [received]);

  const patchSupply = (patch: Partial<typeof supply>) => {
    onProjectUpdate?.({ supply: { ...supply, ...patch } });
  };

  const updateOffers = (next: SupplierOffer[]) => patchSupply({ supplier_offers: next });

  const addOffer = () => {
    const name = newName.trim();
    if (!name) return;
    updateOffers([
      ...offers,
      { id: `off-${Date.now()}`, supplier_name: name, status: 'requested' },
    ]);
    setNewName('');
    toast.success(`Запрос КП отправлен: ${name}`);
  };

  const patchOffer = (id: string, patch: Partial<SupplierOffer>) => {
    updateOffers(offers.map(o => (o.id === id ? { ...o, ...patch } : o)));
  };

  const selectOffer = (id: string) => {
    updateOffers(offers.map(o => ({
      ...o,
      status: o.id === id ? 'selected' : o.status === 'selected' ? 'received' : o.status,
    })));
    const winner = offers.find(o => o.id === id);
    toast.success(`Поставщик выбран: ${winner?.supplier_name ?? ''}`);
  };

  const removeOffer = (id: string) => updateOffers(offers.filter(o => o.id !== id));

  const expected = supply.delivery_expected_at ? new Date(supply.delivery_expected_at) : null;
  const arrived = !!supply.delivery_arrived_at;
  const daysLeft = expected && !arrived ? daysBetween(new Date(), expected) : null;
  const overdue = daysLeft !== null && daysLeft < 0;

  const [claimBusy, setClaimBusy] = useState<SupplierClaimKind | null>(null);

  const createTask = async (title: string, deadline?: string, priority: 'medium' | 'high' = 'medium') => {
    try {
      await tasksApi.create({
        project_id: Number(project.id),
        title,
        assignee_role: 'logistician',
        status: 'todo',
        priority,
        stage: 'supply',
        is_manual: true,
        created_by: 'Система',
        deadline: deadline ? deadline.slice(0, 10) : undefined,
      });
      return true;
    } catch (e) {
      console.warn('[SupplyProcurementCard] task create failed', e);
      return false;
    }
  };

  /** 1. Оплата → автозадача контроля поставки */
  const handlePaidChange = async (value: string) => {
    patchSupply({
      purchase_paid_at: value || undefined,
      purchase_paid: !!value,
    });
    if (value && !supply.delivery_control_task_created) {
      const ok = await createTask(
        `Проконтролировать поставку оборудования (${selected?.supplier_name ?? 'поставщик'})`,
        supply.delivery_expected_at,
      );
      patchSupply({
        purchase_paid_at: value,
        purchase_paid: true,
        delivery_control_task_created: true,
      });
      if (ok) toast.success('Создана задача: проконтролировать поставку');
    }
  };

  /** 2. Фактическая поставка → автозадача приёмки */
  const handleArrivedChange = async (value: string) => {
    patchSupply({ delivery_arrived_at: value || undefined });
    if (value && !supply.acceptance_task_created && !supply.acceptance_done) {
      const ok = await createTask('Провести приёмку оборудования и постановку на склад', value, 'high');
      patchSupply({ delivery_arrived_at: value, acceptance_task_created: true });
      if (ok) toast.success('Создана задача: провести приёмку');
    }
  };

  /** 3. Претензия поставщику: срыв срока или замечания приёмки */
  const generateClaim = async (kind: SupplierClaimKind) => {
    if (!selected) return;
    setClaimBusy(kind);
    try {
      const { blob, fileName } = generateSupplierClaimPdf(kind, {
        requestNumber: project.request_number,
        supplierName: selected.supplier_name,
        amount: selected.amount,
        address: project.address,
        objectTitle: project.title,
        paidAt: supply.purchase_paid_at,
        expectedAt: kind === 'delivery_overdue' ? supply.delivery_expected_at : supply.delivery_arrived_at,
        overdueDays: daysLeft !== null ? Math.abs(daysLeft) : undefined,
        defects: supply.acceptance_note,
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);

      try {
        await filesApi.upload(
          project.id,
          new File([blob], fileName, { type: 'application/pdf' }),
          `supplier_claim_${kind}`,
        );
      } catch {
        // локальная генерация всё равно состоялась
      }

      await createTask(
        `Урегулировать с поставщиком: ${selected.supplier_name}`,
        undefined,
        'high',
      );
      patchSupply({
        supplier_claim_sent_at: new Date().toISOString(),
        ...(kind === 'delivery_overdue' ? { delivery_escalated_at: new Date().toISOString() } : {}),
      });
      toast.success('Претензия сформирована, задача на урегулирование создана');
    } catch (e) {
      console.error('[SupplyProcurementCard] claim failed', e);
      toast.error('Не удалось сформировать претензию');
    } finally {
      setClaimBusy(null);
    }
  };


  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-4">
      <div className="flex items-center gap-2">
        <ShoppingCart size={14} className="text-muted-foreground" />
        <h4 className="typo-section-label">Закупка у поставщиков</h4>
        {offers.length > 0 && (
          <Badge variant="outline" className="ml-auto">
            {received.length} из {offers.length} КП получено
          </Badge>
        )}
      </div>

      {/* Запрос и сравнение КП */}
      <div className="space-y-2">
        <p className="typo-descriptor">
          Запросите КП у 2-4 поставщиков, сравните цену и срок поставки, выберите победителя.
        </p>

        {offers.length === 0 ? (
          <p className="typo-descriptor">КП поставщиков пока не запрошены</p>
        ) : (
          <div className="space-y-2">
            {offers.map(offer => (
              <div
                key={offer.id}
                className={cn(
                  'rounded-lg border p-2.5 space-y-2',
                  offer.status === 'selected' ? 'border-status-success/30 bg-status-success/5' : 'border-border',
                )}
              >
                <div className="flex items-center gap-2">
                  <span className="typo-text font-medium truncate flex-1">{offer.supplier_name}</span>
                  {best && best.id === offer.id && offer.status !== 'selected' && (
                    <Badge variant="outline" className="border-primary/30 text-primary bg-primary/10 gap-1">
                      <Trophy size={11} /> Мин. цена
                    </Badge>
                  )}
                  <Badge variant="outline" className={STATUS_STYLES[offer.status]}>
                    {SUPPLIER_OFFER_STATUS_LABELS[offer.status]}
                  </Badge>
                  <Button
                    variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground"
                    onClick={() => removeOffer(offer.id)}
                  >
                    <Trash2 size={13} />
                  </Button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <Label className="typo-descriptor">Сумма, ₽</Label>
                    <Input
                      type="number" className="h-8 text-sm"
                      value={offer.amount ?? ''}
                      onChange={(e) => patchOffer(offer.id, {
                        amount: e.target.value ? Number(e.target.value) : undefined,
                        status: offer.status === 'requested' ? 'received' : offer.status,
                        received_at: offer.received_at || new Date().toISOString(),
                      })}
                    />
                  </div>
                  <div>
                    <Label className="typo-descriptor">Срок, дней</Label>
                    <Input
                      type="number" className="h-8 text-sm"
                      value={offer.delivery_days ?? ''}
                      onChange={(e) => patchOffer(offer.id, {
                        delivery_days: e.target.value ? Number(e.target.value) : undefined,
                      })}
                    />
                  </div>
                  <div>
                    <Label className="typo-descriptor">Статус</Label>
                    <Select
                      value={offer.status}
                      onValueChange={(v: SupplierOfferStatus) => (
                        v === 'selected' ? selectOffer(offer.id) : patchOffer(offer.id, { status: v })
                      )}
                    >
                      <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {(Object.keys(SUPPLIER_OFFER_STATUS_LABELS) as SupplierOfferStatus[]).map(s => (
                          <SelectItem key={s} value={s}>{SUPPLIER_OFFER_STATUS_LABELS[s]}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <FileAttachmentRow
                  name={`КП — ${offer.supplier_name}`}
                  uploaded={!!offer.file_id}
                  projectId={project.id}
                  category={`supplier_offer_${offer.id}`}
                  accept="application/pdf,image/*"
                  ext="pdf"
                  onUpload={(file) => patchOffer(offer.id, {
                    file_id: file?.id,
                    file_name: file?.original_name,
                    status: offer.status === 'requested' ? 'received' : offer.status,
                    received_at: offer.received_at || new Date().toISOString(),
                  })}
                  onDelete={() => patchOffer(offer.id, { file_id: undefined, file_name: undefined })}
                />

                {offer.status !== 'selected' && (
                  <Button
                    variant="outline" size="sm" className="h-7 gap-1.5"
                    onClick={() => selectOffer(offer.id)}
                  >
                    <Check size={12} /> Выбрать этого поставщика
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2">
          <Input
            className="h-8 text-sm" placeholder="Название поставщика"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') addOffer(); }}
          />
          <Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={addOffer} disabled={!newName.trim()}>
            <Plus size={12} /> Запросить КП
          </Button>
        </div>
      </div>

      {/* Оплата и поставка */}
      <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-3">
        <div className="flex items-center gap-2">
          <Wallet size={14} className="text-muted-foreground" />
          <span className="typo-text font-medium">Оплата и поставка</span>
          {selected && (
            <span className="typo-descriptor ml-auto">
              {selected.supplier_name} · {formatRub(selected.amount)}
            </span>
          )}
        </div>

        {!selected ? (
          <p className="typo-descriptor">Сначала выберите поставщика</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="typo-descriptor">Дата оплаты</Label>
                <Input
                  type="date" className="h-8 text-sm"
                  value={supply.purchase_paid_at ? supply.purchase_paid_at.slice(0, 10) : ''}
                  onChange={(e) => handlePaidChange(e.target.value)}
                />
              </div>
              <div>
                <Label className="typo-descriptor">Ожидаемая поставка</Label>
                <Input
                  type="date" className="h-8 text-sm"
                  value={supply.delivery_expected_at ? supply.delivery_expected_at.slice(0, 10) : ''}
                  onChange={(e) => patchSupply({ delivery_expected_at: e.target.value || undefined })}
                />
              </div>
              <div>
                <Label className="typo-descriptor">Фактическая поставка</Label>
                <Input
                  type="date" className="h-8 text-sm"
                  value={supply.delivery_arrived_at ? supply.delivery_arrived_at.slice(0, 10) : ''}
                  onChange={(e) => handleArrivedChange(e.target.value)}
                />
              </div>
              <div className="flex items-end">
                <Button
                  variant={supply.acceptance_done ? 'default' : 'outline'}
                  size="sm" className="h-8 gap-1.5 w-full"
                  onClick={() => patchSupply({
                    acceptance_done: !supply.acceptance_done,
                    warehouse_received: !supply.acceptance_done,
                  })}
                >
                  <PackageCheck size={13} />
                  {supply.acceptance_done ? 'Приёмка выполнена' : 'Отметить приёмку'}
                </Button>
              </div>
            </div>

            {daysLeft !== null && (
              <div className={cn(
                'flex items-center gap-1.5 text-sm',
                daysLeft < 0 ? 'text-status-danger' : daysLeft <= 3 ? 'text-status-warning' : 'text-muted-foreground',
              )}>
                {daysLeft < 0 ? <AlertTriangle size={13} /> : <Truck size={13} />}
                {daysLeft < 0
                  ? `Поставка просрочена на ${Math.abs(daysLeft)} дн.`
                  : `До поставки ${daysLeft} дн.`}
              </div>
            )}

            {overdue && (
              <div className="rounded-lg border border-status-danger/30 bg-status-danger/5 p-2.5 space-y-2">
                <div className="flex items-center gap-1.5 text-sm text-status-danger">
                  <BellRing size={13} />
                  Срыв срока поставки — нужна эскалация
                </div>
                <p className="typo-descriptor">
                  Сформируйте претензию поставщику: документ скачается, попадёт в документы проекта,
                  а на логиста создастся задача «Урегулировать с поставщиком».
                </p>
                <Button
                  variant="outline" size="sm" className="h-7 gap-1.5"
                  disabled={claimBusy !== null}
                  onClick={() => generateClaim('delivery_overdue')}
                >
                  {claimBusy === 'delivery_overdue'
                    ? <Loader2 size={12} className="animate-spin" />
                    : <FileDown size={12} />}
                  Претензия по срокам
                </Button>
                {supply.delivery_escalated_at && (
                  <p className="typo-descriptor">
                    Эскалировано {new Date(supply.delivery_escalated_at).toLocaleDateString('ru-RU')}
                  </p>
                )}
              </div>
            )}

            <div>
              <Label className="typo-descriptor">Замечания по приёмке</Label>
              <Textarea
                className="min-h-[52px] resize-none text-sm"
                value={supply.acceptance_note ?? ''}
                onChange={(e) => patchSupply({ acceptance_note: e.target.value })}
                placeholder="Недостача, брак, пересорт..."
              />
              {!!supply.acceptance_note?.trim() && (
                <Button
                  variant="outline" size="sm" className="h-7 gap-1.5 mt-2"
                  disabled={claimBusy !== null}
                  onClick={() => generateClaim('acceptance_defects')}
                >
                  {claimBusy === 'acceptance_defects'
                    ? <Loader2 size={12} className="animate-spin" />
                    : <FileDown size={12} />}
                  Претензия по качеству/комплектности
                </Button>
              )}

            </div>
          </>
        )}
      </div>
    </div>
  );
}
