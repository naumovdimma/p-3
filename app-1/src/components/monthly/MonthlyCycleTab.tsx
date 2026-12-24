import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRole } from '@/contexts/RoleContext';
import { maintenanceVisitsApi } from '@/services/maintenance-visits';
import { visitEvidence } from '@/services/monthly-visit-evidence';
import { CycleVisits } from './CycleVisits';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ChevronLeft,
  ChevronRight,
  HardHat,
  Wallet,
  FileText,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  Siren,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { monthlyApi, getCycleTotal, getExtrasTotal } from '@/services/monthly-projects';
import { CycleAttachSlot } from './CycleAttachSlot';
import { MonthlyCycleExtras } from './MonthlyCycleExtras';
import { useAuth } from '@/contexts/AuthContext';
import { monthlyFilesApi } from '@/services/monthly-projects';
import { generateMonthlyClaimPdf } from '@/services/monthly-claim-pdf-generator';
import type {
  MonthlyProject,
  MonthlyServiceCycle,
  MonthlyCycleObject,
  MonthlyObjectState,
  MonthlyIncident,
} from '@/types/monthly-project';

const MONTH_NAMES = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
];
const MONTH_GEN = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

const STATE_LABEL: Record<MonthlyObjectState, string> = {
  green: 'ТО проведено',
  yellow: 'Выезд назначен',
  red: 'Инцидент / просрочка',
};
const STATE_DOT: Record<MonthlyObjectState, string> = {
  green: 'bg-emerald-500',
  yellow: 'bg-amber-500',
  red: 'bg-status-error',
};
const STATE_ROW: Record<MonthlyObjectState, string> = {
  green: 'border-emerald-500/40 bg-emerald-500/5',
  yellow: 'border-amber-500/40 bg-amber-500/5',
  red: 'border-status-error/40 bg-status-error-bg/40',
};

const fmtMoney = (n: number) => `${new Intl.NumberFormat('ru-RU').format(n)} ₽`;
const dayMs = 24 * 3600 * 1000;

function daysWord(n: number) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return 'дней';
  if (b === 1) return 'день';
  if (b >= 2 && b <= 4) return 'дня';
  return 'дней';
}

function hoursBetween(from?: string, to?: string): number | null {
  if (!from || !to) return null;
  const d = (new Date(to).getTime() - new Date(from).getTime()) / 3600000;
  return Number.isFinite(d) ? Math.round(d * 10) / 10 : null;
}

interface Props {
  project: MonthlyProject;
  canManage: boolean;
  isEngineer: boolean;
}

export function MonthlyCycleTab({ project, canManage, isEngineer }: Props) {
  const { user } = useAuth();
  const { role } = useRole();
  const canSeeVisits = !!role && !['accountant', 'chief_accountant'].includes(role);
  const visitQuery = useQuery({
    queryKey: ['monthly-visits', user?.id, role, project.id],
    queryFn: () => maintenanceVisitsApi.forContract(project.id),
    enabled: canSeeVisits,
    retry: 1,
    refetchInterval: 60_000,
    gcTime: 0,
  });
  const visits = canSeeVisits ? visitQuery.data : undefined;
  const userName = user?.name || user?.username;
  const now = new Date();
  const cy = now.getFullYear();
  const cm = now.getMonth() + 1;
  const [contour, setContour] = useState<'tech' | 'admin'>('tech');

  /** Показываем также месяцы выездов, для которых финансовый цикл ещё не открыт. */
  const periods = useMemo(() => {
    const keys = new Map<string, { y: number; m: number }>();
    project.cycles.forEach((c) => keys.set(`${c.period_year}-${c.period_month}`, { y: c.period_year, m: c.period_month }));
    visits?.forEach(v => {
      if (!v.visit_date) return;
      const [y, m] = v.visit_date.split('-').map(Number);
      keys.set(`${y}-${m}`, { y, m });
    });
    keys.set(`${cy}-${cm}`, { y: cy, m: cm });
    return [...keys.values()].sort((a, b) => a.y - b.y || a.m - b.m);
  }, [project.cycles, visits, cy, cm]);

  // Loading older visits can insert periods before the selected month.
  const [selected, setSelected] = useState({ y: cy, m: cm });
  const index = periods.findIndex(p => p.y === selected.y && p.m === selected.m);
  const pIdx = index < 0 ? periods.findIndex(p => p.y === cy && p.m === cm) : index;
  const period = periods[pIdx];
  const cycle = project.cycles.find((c) => c.period_year === period.y && c.period_month === period.m);
  const evidence = useMemo(() => visitEvidence(project, visits ?? [], period.y, period.m),
    [project, visits, period.y, period.m]);

  const daysInMonth = new Date(period.y, period.m, 0).getDate();
  const billingDay = Math.min(project.billing_day || 30, daysInMonth);
  const billingDate = cycle ? new Date(cycle.billing_date) : new Date(period.y, period.m - 1, billingDay);
  const daysToBilling = Math.ceil((billingDate.getTime() - Date.now()) / dayMs);

  const survey = cycle?.survey;
  const objects: MonthlyCycleObject[] = useMemo(() => {
    const saved = survey?.objects ?? [];
    return project.addresses.map((a) => {
      const found = saved.find((o) => o.address_id === a.id);
      return found ?? { address_id: a.id, state: 'yellow' as MonthlyObjectState };
    });
  }, [survey?.objects, project.addresses]);

  const incidents: MonthlyIncident[] = survey?.incidents ?? [];
  const openIncidents = incidents.filter((i) => !i.closed).length;

  const journalDocs = cycle ? project.documents.filter((d) => d.cycle_id === cycle.id && d.type === 'to_journal') : [];
  const photoDocs = cycle ? project.documents.filter((d) => d.cycle_id === cycle.id && d.type === 'photo_fix') : [];
  const hasDocFor = (type: 'to_journal' | 'photo_fix', addressId: string) =>
    !!cycle &&
    (!!evidence.byAddress.get(addressId)?.files[type].length || project.documents.some(
      (d) => d.cycle_id === cycle.id && d.type === type && d.category === `${type}#${addressId}`,
    ));
  /** Подтверждение ТО: по каждому объекту нужен журнал и фотофиксация */
  const evidenceReady =
    objects.length > 0 &&
    objects.every((o) => hasDocFor('to_journal', o.address_id) && hasDocFor('photo_fix', o.address_id));
  const allGreen = objects.length > 0 && objects.every((o) => o.state === 'green');
  const toDone = !!survey?.submitted_at;
  // The cycle update and save-survey endpoints require a manager with technical access.
  const canEditTech = canManage && canSeeVisits;
  const canAttach = canManage || isEngineer;

  const patch = (p: Parameters<typeof monthlyApi.patchCycleSurvey>[2]) => {
    if (!cycle) return;
    void monthlyApi.patchCycleSurvey(project.id, cycle.id, p)
      .catch(() => toast.error('Не удалось сохранить изменения в цикле ТО'));
  };

  const setObjectState = (addressId: string, state: MonthlyObjectState) => {
    patch({ objects: objects.map((o) => (o.address_id === addressId ? { ...o, state } : o)) });
  };
  const setObjectField = (addressId: string, field: 'planned_date' | 'note', value: string) => {
    patch({ objects: objects.map((o) => (o.address_id === addressId ? { ...o, [field]: value } : o)) });
  };

  const addIncident = () => {
    const inc: MonthlyIncident = {
      id: `avr-${Date.now()}`,
      reported_at: new Date().toISOString().slice(0, 16),
      sla_arrival_hours: 4,
      sla_resolve_hours: 24,
    };
    patch({ incidents: [...incidents, inc] });
  };
  const updateIncident = (id: string, p: Partial<MonthlyIncident>) => {
    patch({ incidents: incidents.map((i) => (i.id === id ? { ...i, ...p } : i)) });
  };
  const removeIncident = (id: string) => patch({ incidents: incidents.filter((i) => i.id !== id) });

  const [confirming, setConfirming] = useState(false);
  const markToDone = async () => {
    if (!cycle || confirming || !canEditTech || !evidenceReady || !allGreen) return;
    setConfirming(true);
    try {
      await monthlyApi.saveCycleSurvey(project.id, cycle.id, {
        ...survey,
        investigation_done: true,
        journal_photographed: true,
        photos: [...photoDocs.map(d => d.name), ...evidence.files('photo_fix').map(f => f.original_name || 'Фото')],
        journal_photos: [...journalDocs.map(d => d.name), ...evidence.files('to_journal').map(f => f.original_name || 'Журнал')],
        maintenance_visits: evidence.accepted.map(v => ({
          visit_id: v.id, object_id: v.object_id, file_ids: (v.files ?? []).map(f => f.id),
        })),
        objects,
        incidents,
      });
      toast.success('ТО за период отмечено выполненным');
    } catch {
      toast.error('Не удалось подтвердить ТО. Проверьте права доступа и повторите попытку.');
    } finally {
      setConfirming(false);
    }
  };

  const overdueDays = cycle && !cycle.paid
    ? Math.floor((Date.now() - billingDate.getTime()) / dayMs) - (project.payment_deadline_days || 0)
    : 0;
  const isOverdue = overdueDays > 0;

  const [claimBusy, setClaimBusy] = useState(false);

  /** Формирует PDF уведомления о приостановке и прикрепляет его к циклу. */
  const generateClaim = async () => {
    if (!cycle) return;
    setClaimBusy(true);
    try {
      const due = new Date(billingDate.getTime() + (project.payment_deadline_days || 0) * dayMs);
      const { blob, fileName } = generateMonthlyClaimPdf({
        requestNumber: project.request_number,
        clientName: project.client_name,
        clientInn: project.client_inn,
        addresses: project.addresses.map((a) => a.address),
        periodLabel: `${MONTH_NAMES[period.m - 1].toLowerCase()} ${period.y}`,
        amount: getCycleTotal(cycle),
        dueDate: due,
        overdueDays,
      });
      await monthlyFilesApi.upload(
        project.id,
        cycle.id,
        'warning_letter',
        new File([blob], fileName, { type: 'application/pdf' }),
      );
      patch({ suspension_notified_at: new Date().toISOString() });
      toast.success('Уведомление о приостановке сформировано');
    } catch (e) {
      console.warn('[monthly] claim generation failed', e);
      toast.error('Не удалось сформировать уведомление');
    } finally {
      setClaimBusy(false);
    }
  };

  const addrLabel = (id?: string) =>
    project.addresses.find((a) => a.id === id)?.address ?? 'Все объекты';

  return (
    <div className="space-y-4">
      {/* Month switcher */}
      <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-2 py-1.5">
        <Button aria-label="Предыдущий месяц" variant="ghost" size="icon" className="h-8 w-8" disabled={pIdx <= 0} onClick={() => setSelected(periods[pIdx - 1])}>
          <ChevronLeft size={16} />
        </Button>
        <div className="text-center min-w-0">
          <div className="text-[14px] font-medium">
            {MONTH_NAMES[period.m - 1]} {period.y}
          </div>
          <div className="typo-descriptor text-[12px] text-muted-foreground">
            {cycle
              ? `Закрытие ${billingDate.getDate()} ${MONTH_GEN[billingDate.getMonth()]} · ${fmtMoney(getCycleTotal(cycle))}`
                + ((cycle.period_months ?? 1) > 1 ? ` · за ${cycle.period_months} мес.` : '')
              : 'Цикл не открыт'}
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={pIdx >= periods.length - 1}
          aria-label="Следующий месяц"
          onClick={() => setSelected(periods[pIdx + 1])}
        >
          <ChevronRight size={16} />
        </Button>
      </div>

      {/* Contour switcher */}
      <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1">
        {([
          { key: 'tech' as const, label: 'Технический контур', icon: HardHat },
          { key: 'admin' as const, label: 'Финансы и админ.', icon: Wallet },
        ]).map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setContour(key)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 h-9 rounded-[4px] text-[13px] transition-colors',
              contour === key ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {canSeeVisits && contour === 'tech' && visitQuery.isLoading && (
        <p role="status" className="text-xs text-muted-foreground">Загружаем анкеты монтажников…</p>
      )}
      {canSeeVisits && contour === 'tech' && visitQuery.isError && (
        <div role="alert" className="text-sm text-destructive">Не удалось обновить анкеты.
          <Button variant="link" size="sm" onClick={() => void visitQuery.refetch()}>Повторить</Button>
        </div>
      )}
      {!cycle ? (
        <div className="rounded-md border border-dashed border-border p-4 text-center space-y-2">
          <div className="text-sm text-muted-foreground">
            Цикл за {MONTH_NAMES[period.m - 1].toLowerCase()} {period.y} ещё не открыт.
          </div>
          {contour === 'tech' && <CycleVisits visits={evidence.period} />}
          {period.y === cy && period.m === cm && canManage && ['work_start', 'recurring', 'payment'].includes(project.status) && (
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                const c = await monthlyApi.createCycleNow(project.id);
                toast[c ? 'success' : 'info'](c ? 'Цикл создан' : 'Цикл за этот месяц уже есть');
              }}
            >
              Открыть цикл сейчас
            </Button>
          )}
        </div>
      ) : contour === 'tech' ? (
        <div className="space-y-4">
          {/* Objects tree */}
          <section className="rounded-md border border-border p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-medium flex items-center gap-1.5">
                <MapPin size={14} /> Объекты обслуживания
              </h3>
              <Badge variant="outline" className="font-normal">
                {objects.filter((o) => o.state === 'green').length}/{objects.length} готово
              </Badge>
            </div>
            {objects.length === 0 && <div className="text-xs text-muted-foreground">Адреса не заданы</div>}
            {objects.map((o) => (
              <div key={`${cycle.id}-${o.address_id}`} className={cn('rounded-md border p-2.5 space-y-2', STATE_ROW[o.state])}>
                <div className="flex items-start gap-2">
                  <span className={cn('mt-1.5 h-2.5 w-2.5 rounded-full shrink-0', STATE_DOT[o.state])} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-medium break-words">{addrLabel(o.address_id)}</div>
                    <div className="typo-descriptor text-[12px] text-muted-foreground">{STATE_LABEL[o.state]}</div>
                  </div>
                  {canEditTech && (
                    <Select value={o.state} onValueChange={(v) => setObjectState(o.address_id, v as MonthlyObjectState)}>
                      <SelectTrigger className="h-8 w-[132px] text-xs shrink-0">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="green">🟢 ТО проведено</SelectItem>
                        <SelectItem value="yellow">🟡 Выезд назначен</SelectItem>
                        <SelectItem value="red">🔴 Инцидент</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </div>
                {canEditTech && (
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      type="date"
                      className="h-8 text-xs"
                      value={o.planned_date ?? ''}
                      onChange={(e) => setObjectField(o.address_id, 'planned_date', e.target.value)}
                      title="Плановый выезд / наряд"
                    />
                    <Input
                      className="h-8 text-xs"
                      placeholder="Примечание"
                      defaultValue={o.note ?? ''}
                      onBlur={(e) => { if (e.target.value !== (o.note ?? '')) setObjectField(o.address_id, 'note', e.target.value); }}
                    />
                  </div>
                )}
                {!canEditTech && o.planned_date && <div className="text-xs text-muted-foreground">Плановый выезд · {o.planned_date.split('-').reverse().join('.')}</div>}
                {!canEditTech && o.note && <div className="text-xs text-muted-foreground">{o.note}</div>}
              </div>
            ))}
          </section>

          {/* Подтверждение ТО (по объектам) */}
          <section className="rounded-md border border-border p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-medium flex items-center gap-1.5">
                <FileText size={14} /> Подтверждение ТО
              </h3>
              {toDone ? (
                <Badge variant="outline" className="font-normal text-emerald-600 border-emerald-200">
                  <CheckCircle2 size={12} className="mr-1" /> ТО выполнено
                </Badge>
              ) : (
                <Badge variant="outline" className="font-normal">Не подтверждено</Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Подтверждения ниже может прикрепить и исполнитель — через свою задачу в разделе «Задачи».
            </p>
            <CycleAttachSlot
              project={project}
              cycle={cycle}
              label="Подтверждение выезда"
              hint="Фото с объекта / отметка о прибытии"
              docType="visit_confirm"
              visitFiles={evidence.files('visit_confirm')}
              visitSummary={evidence.period.length ? `Выездов по анкетам за месяц · ${evidence.period.length}` : undefined}
              accept="image/*,application/pdf"
              disabled={!canAttach}
            />
            <CycleAttachSlot
              project={project}
              cycle={cycle}
              label="Подтверждение проведения ТО"
              hint="Журнал с подписью, протоколы измерений"
              docType="to_confirm"
              visitFiles={evidence.files('to_confirm')}
              visitSummary={evidence.accepted.length ? `Сдано анкет · ${evidence.accepted.length}. Материалы сгруппированы по адресам.` : undefined}
              accept="image/*,application/pdf,.xls,.xlsx"
              disabled={!canAttach}
            />
            {objects.length === 0 && <div className="text-xs text-muted-foreground">Адреса не заданы</div>}
            {!!evidence.unassigned.length && (
              <div className="space-y-2 rounded-md border p-3">
                <p className="text-xs text-amber-700">Уточните связь объекта с адресом договора. Эти анкеты не учитываются при подтверждении.</p>
                <CycleVisits visits={evidence.unassigned} />
              </div>
            )}
            {objects.map((o) => (
              <div key={o.address_id} className="rounded-md border border-border bg-muted/10 p-2.5 space-y-2">
                <div className="flex items-center gap-2">
                  <MapPin size={13} className="text-muted-foreground shrink-0" />
                  <div className="text-[13px] font-medium break-words">{addrLabel(o.address_id)}</div>
                </div>
                <CycleVisits visits={evidence.byAddress.get(o.address_id)?.visits ?? []} address={addrLabel(o.address_id)} />
                <CycleAttachSlot
                  project={project}
                  cycle={cycle}
                  addressId={o.address_id}
                  label="Журнал ТО с подписью заказчика"
                  visitFiles={evidence.byAddress.get(o.address_id)?.files.to_journal}
                  hint="Скан или фото страницы журнала"
                  docType="to_journal"
                  disabled={!canAttach}
                />
                <CycleAttachSlot
                  project={project}
                  cycle={cycle}
                  addressId={o.address_id}
                  label="Фотофиксация"
                  visitFiles={evidence.byAddress.get(o.address_id)?.files.photo_fix}
                  hint="Колодец / шкаф / муфта"
                  docType="photo_fix"
                  accept="image/*"
                  disabled={!canAttach}
                />
                <CycleAttachSlot
                  project={project}
                  cycle={cycle}
                  addressId={o.address_id}
                  label="Протоколы измерений"
                  visitFiles={evidence.byAddress.get(o.address_id)?.files.protocol}
                  hint="Файлы измерительных приборов"
                  docType="protocol"
                  disabled={!canAttach}
                />
              </div>
            ))}
            <Textarea
              className="text-[13px]"
              rows={2}
              placeholder="Комментарий инженера по периоду"
              key={cycle.id}
              defaultValue={survey?.comment ?? ''}
              disabled={!canEditTech}
              onBlur={(e) => { if (e.target.value !== (survey?.comment ?? '')) patch({ comment: e.target.value }); }}
            />
            {canEditTech && !toDone && (
              <Button className="w-full" disabled={confirming || !evidenceReady || !allGreen} onClick={markToDone}>
                Подтвердить выполнение ТО за период
              </Button>
            )}
            {canEditTech && !toDone && (!evidenceReady || !allGreen) && (
              <div className="text-[12px] text-muted-foreground">
                Для каждого объекта отметьте «ТО проведено» и приложите журнал и фото. Подойдут и файлы из сданных анкет.
              </div>
            )}
          </section>

          {/* АВР */}
          <section className="rounded-md border border-border p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-medium flex items-center gap-1.5">
                <Siren size={14} /> АВР за период
              </h3>
              <div className="flex items-center gap-2">
                {openIncidents > 0 && (
                  <Badge className="bg-status-error-bg text-status-error hover:bg-status-error-bg font-normal">
                    открытых: {openIncidents}
                  </Badge>
                )}
                {canEditTech && (
                  <Button size="sm" variant="outline" className="h-7" onClick={addIncident}>
                    <Plus size={12} className="mr-1" /> Выезд
                  </Button>
                )}
              </div>
            </div>
            {incidents.length === 0 && <div className="text-xs text-muted-foreground">Аварийных выездов не было</div>}
            {incidents.map((i) => {
              const arrival = hoursBetween(i.reported_at, i.arrived_at);
              const resolve = hoursBetween(i.reported_at, i.resolved_at);
              const slaArrivalOk = arrival !== null && arrival <= (i.sla_arrival_hours ?? 4);
              const slaResolveOk = resolve !== null && resolve <= (i.sla_resolve_hours ?? 24);
              return (
                <div key={i.id} className="rounded-md border border-border p-2.5 space-y-2 bg-muted/20">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[13px] font-medium truncate">{addrLabel(i.address_id)}</div>
                    {canEditTech && (
                      <button className="text-muted-foreground hover:text-status-error" onClick={() => removeIncident(i.id)}>
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                  {canEditTech ? (
                    <>
                      <Select
                        value={i.address_id ?? 'all'}
                        onValueChange={(v) => updateIncident(i.id, { address_id: v === 'all' ? undefined : v })}
                      >
                        <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Все объекты</SelectItem>
                          {project.addresses.map((a) => (
                            <SelectItem key={a.id} value={a.id}>{a.address}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className="grid grid-cols-3 gap-2">
                        <label className="space-y-1">
                          <span className="text-[11px] text-muted-foreground">Обращение</span>
                          <Input
                            type="datetime-local"
                            className="h-8 text-xs"
                            value={i.reported_at?.slice(0, 16) ?? ''}
                            onChange={(e) => updateIncident(i.id, { reported_at: e.target.value })}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-muted-foreground">Прибытие</span>
                          <Input
                            type="datetime-local"
                            className="h-8 text-xs"
                            value={i.arrived_at?.slice(0, 16) ?? ''}
                            onChange={(e) => updateIncident(i.id, { arrived_at: e.target.value })}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-muted-foreground">Устранение</span>
                          <Input
                            type="datetime-local"
                            className="h-8 text-xs"
                            value={i.resolved_at?.slice(0, 16) ?? ''}
                            onChange={(e) =>
                              updateIncident(i.id, { resolved_at: e.target.value, closed: !!e.target.value })
                            }
                          />
                        </label>
                      </div>
                      <Input
                        className="h-8 text-xs"
                        placeholder="Описание аварии / выполненные работы"
                        defaultValue={i.description ?? ''}
                        onBlur={(e) => updateIncident(i.id, { description: e.target.value })}
                      />
                    </>
                  ) : (
                    i.description && <div className="text-xs text-muted-foreground">{i.description}</div>
                  )}
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <Badge
                      variant="outline"
                      className={cn('font-normal', arrival !== null && (slaArrivalOk ? 'text-emerald-600 border-emerald-200' : 'text-status-error border-status-error/40'))}
                    >
                      Прибытие: {arrival !== null ? `${arrival} ч / SLA ${i.sla_arrival_hours ?? 4} ч` : '—'}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={cn('font-normal', resolve !== null && (slaResolveOk ? 'text-emerald-600 border-emerald-200' : 'text-status-error border-status-error/40'))}
                    >
                      Устранение: {resolve !== null ? `${resolve} ч / SLA ${i.sla_resolve_hours ?? 24} ч` : 'в работе'}
                    </Badge>
                  </div>
                </div>
              );
            })}
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Payment / countdown widget */}
          <section
            className={cn(
              'rounded-md border p-3 space-y-1',
              cycle.paid
                ? 'border-emerald-500/40 bg-emerald-500/5'
                : isOverdue
                  ? 'border-status-error/50 bg-status-error-bg/50'
                  : 'border-border bg-muted/30',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[13px] text-muted-foreground flex items-center gap-1.5">
                <Clock size={13} /> Дата закрытия
              </div>
              <div className="text-right">
                <div className="text-[14px] font-medium">{fmtMoney(getCycleTotal(cycle))}</div>
                {getExtrasTotal(cycle) > 0 && (
                  <div className="typo-descriptor text-muted-foreground">
                    абонплата {fmtMoney(cycle.amount)} + доп. {fmtMoney(getExtrasTotal(cycle))}
                  </div>
                )}
              </div>
            </div>
            <div className="text-[14px] font-medium">
              {billingDate.getDate()} {MONTH_GEN[billingDate.getMonth()]} {billingDate.getFullYear()}
            </div>
            <div className={cn('text-[13px]', isOverdue && !cycle.paid ? 'text-status-error' : 'text-muted-foreground')}>
              {cycle.paid
                ? `Оплачено${cycle.paid_at ? ` ${new Date(cycle.paid_at).toLocaleDateString('ru-RU')}` : ''}`
                : isOverdue
                  ? `Просрочка ${overdueDays} ${daysWord(overdueDays)} — дебиторка`
                  : daysToBilling >= 0
                    ? `До закрытия осталось ${daysToBilling} ${daysWord(daysToBilling)}`
                    : `Ожидаем оплату (${project.payment_deadline_days} дн. по договору)`}
            </div>
          </section>

          <MonthlyCycleExtras project={project} cycle={cycle} canManage={canManage} userName={userName} />

          {/* Docs generator */}
          <section className="rounded-md border border-border p-3 space-y-2">
            <h3 className="text-[14px] font-medium flex items-center gap-1.5">
              <FileText size={14} /> Закрывающие документы
            </h3>
            {!toDone && !project.is_channel_only && (
              <div className="flex items-start gap-1.5 text-[12px] text-amber-600">
                <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                Формирование недоступно: в техническом контуре нет статуса «ТО выполнено».
              </div>
            )}
            {canManage && (
              <Button
                className="w-full"
                disabled={cycle.docs_generated || (!toDone && !project.is_channel_only)}
                onClick={() => {
                  void monthlyApi.generateDocs(project.id, cycle.id);
                  void monthlyApi.log(project.id, `Сформированы УПД / Акт за период ${cycle.period_month}.${cycle.period_year}`);
                  toast.success('УПД / Акт и счёт сформированы');
                }}
              >
                {cycle.docs_generated ? 'УПД / Акт сформированы' : 'Сформировать УПД / Акт'}
              </Button>
            )}
            <div className="text-[12px] text-muted-foreground">
              Документы формируются в 1С — здесь их можно только просмотреть и скачать.
            </div>
            <CycleAttachSlot project={project} cycle={cycle} label="Акты / УПД" docType="act" downloadOnly />
            <CycleAttachSlot project={project} cycle={cycle} label="Счета" docType="invoice" downloadOnly />
            <CycleAttachSlot project={project} cycle={cycle} label="Другие документы" docType="upload" downloadOnly />
          </section>

          {/* Payment control */}
          <section className="rounded-md border border-border p-3 space-y-2">
            <h3 className="text-[14px] font-medium flex items-center gap-1.5">
              <Wallet size={14} /> Оплата
            </h3>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <Badge variant="outline" className={cn('font-normal', cycle.paid && 'text-emerald-600 border-emerald-200')}>
                {cycle.paid ? '✓ Оплачено' : 'не оплачено'}
              </Badge>
              <Badge variant="outline" className={cn('font-normal', cycle.docs_generated && 'text-emerald-600 border-emerald-200')}>
                {cycle.docs_generated ? '✓ Документы' : 'без документов'}
              </Badge>
            </div>
            {canManage && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const period = `${cycle.period_month}.${cycle.period_year}`;
                  if (cycle.paid) {
                    void monthlyApi.unmarkPaid(project.id, cycle.id);
                    void monthlyApi.log(project.id, `Отменена отметка об оплате за период ${period}`);
                    toast.success('Оплата отменена');
                  } else {
                    void monthlyApi.markPaid(project.id, cycle.id);
                    void monthlyApi.log(project.id, `Подтверждена оплата за период ${period}`);
                    toast.success('Отмечена оплата');
                  }
                }}
              >
                {cycle.paid ? 'Отменить оплату' : 'Подтвердить оплату'}
              </Button>
            )}
          </section>

          {/* Debt escalation */}
          {isOverdue && !cycle.paid && (
            <section className="rounded-md border border-status-error/50 bg-status-error-bg/50 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-[14px] font-medium text-status-error">
                <AlertTriangle size={14} /> Эскалация дебиторки
              </div>
              <div className="text-[13px] text-muted-foreground">
                Оплата не поступила спустя {overdueDays} {daysWord(overdueDays)} после срока.
                {survey?.suspension_notified_at &&
                  ` Уведомление сформировано ${new Date(survey.suspension_notified_at).toLocaleDateString('ru-RU')}.`}
              </div>
              {canManage && (
                <Button
                  variant="destructive"
                  className="w-full"
                  disabled={claimBusy}
                  onClick={() => void generateClaim()}
                >
                  {claimBusy
                    ? 'Формируем документ…'
                    : survey?.suspension_notified_at
                      ? 'Сформировать заново'
                      : 'Сформировать уведомление о приостановке'}
                </Button>
              )}
              <div className="text-[12px] text-muted-foreground">
                Документ формируется системой — его можно только просмотреть и скачать.
              </div>
              <CycleAttachSlot
                project={project}
                cycle={cycle}
                label="Уведомление / претензия"
                docType="warning_letter"
                downloadOnly
              />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
