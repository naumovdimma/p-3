import { lazy, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from '@/lib/router-compat';
import { useRole } from '@/contexts/RoleContext';
import { monthlyApi, subscribeMonthly, isCurrentCycleDone, getNextBillingDate } from '@/services/monthly-projects';
import type { MonthlyProject, MonthlyServiceCycle } from '@/types/monthly-project';
import { MONTHLY_COLUMNS, MONTHLY_LIFECYCLE_LABELS } from '@/types/monthly-project';
import { seedMonthlyTestCards } from '@/services/monthly-seed-test-data';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Plus, AlertTriangle, Search, Trash2, PauseCircle } from 'lucide-react';
import { DeferredPanel } from '@/components/ui/deferred-panel';
import { EngineerShortSurveyModal, EngineerFullSurveyModal } from '@/components/monthly/EngineerSurveyModals';
import { monthlyManualTasksApi, subscribeMonthlyManualTasks } from '@/services/monthly-manual-tasks';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const MonthlyProjectWizard = lazy(() => import('./MonthlyProjectWizard').then(m => ({ default: m.MonthlyProjectWizard })));
const MonthlyProjectSheet = lazy(() => import('./MonthlyProjectSheet').then(m => ({ default: m.MonthlyProjectSheet })));

const paymentBadge = (s: MonthlyProject['payment_status']) => {
  if (s === 'paid') return <Badge className="bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/15">Оплачено</Badge>;
  if (s === 'overdue') return <Badge variant="destructive">Просрочка</Badge>;
  return <Badge variant="secondary">Не оплачено</Badge>;
};

function daysUntil(iso: string): number {
  const t = new Date(iso).getTime() - Date.now();
  return Math.round(t / (1000 * 60 * 60 * 24));
}

export function MonthlyServicesBoard() {
  const { role } = useRole();
  const { user } = useAuth();
  const userName = user?.name || user?.username;
  const isEngineer = role === 'engineer';
  const canManage = ['director', 'deputy_director', 'head_manager', 'object_manager', 'admin', 'chief_accountant', 'accountant'].includes(role ?? '');

  const [, setTick] = useState(0);
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [shortSurvey, setShortSurvey] = useState<{ p: MonthlyProject; c: MonthlyServiceCycle } | null>(null);
  const [fullSurvey, setFullSurvey] = useState<MonthlyProject | null>(null);
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  // Run tick on mount + subscribe.
  useEffect(() => {
    monthlyApi.tick();
    void monthlyManualTasksApi.refresh();
    const unsub = subscribeMonthly(() => setTick((n) => n + 1));
    const unsubTasks = subscribeMonthlyManualTasks(() => setTick((n) => n + 1));
    return () => { unsub(); unsubTasks(); };
  }, []);


  // Открытие договора ТО по deep-link ?monthly=ID
  useEffect(() => {
    const id = searchParams.get('monthlyProject') ?? searchParams.get('monthly');
    if (!id) return;
    void monthlyApi.refresh().finally(() => {
      if (monthlyApi.list().some((p) => p.id === id)) setSheetId(id);
      setSearchParams({}, { replace: true });
    });
  }, [searchParams, setSearchParams]);


  const list = monthlyApi.list();
  const projects = useMemo(() => {
    if (!search.trim()) return list;
    const q = search.toLowerCase();
    return list.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.client_name.toLowerCase().includes(q) ||
        p.request_number.toLowerCase().includes(q),
    );
  }, [search, list]);

  const byColumn = useMemo(() => {
    const map: Record<string, MonthlyProject[]> = {};
    for (const col of MONTHLY_COLUMNS) map[col.key] = [];
    for (const p of projects) (map[p.status] ??= []).push(p);
    return map;
  }, [projects]);

  const [seeding, setSeeding] = useState(false);

  const seedDemo = () => {
    if (monthlyApi.list().length > 0) return;
    monthlyApi.create({
      title: 'ТО и каналы: ООО Ромашка',
      client_name: 'ООО «Ромашка»',
      client_inn: '7701234567',
      addresses: [{ id: 'a1', address: 'Москва, ул. Ленина 1', object_type: 'офис' }],
      services: { apu: true, rspi: true, fire: false, channels: true },
      contract_start_date: new Date().toISOString().slice(0, 10),
      contract_end_date: new Date(Date.now() + 365 * 86400_000).toISOString().slice(0, 10),
      billing_day: 30,
      monthly_amount: 25000,
    });
  };

  return (
    <div className="p-4 h-full flex flex-col">
      {/* Toolbar */}
      <div className="flex items-center gap-2 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск"
            className="pl-7 h-9 w-full"
          />
        </div>
        {canManage && (
          <>
            {projects.length === 0 && (
              <Button variant="ghost" size="sm" onClick={seedDemo}>Demo</Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                try {
                  const n = await seedMonthlyTestCards(userName);
                  toast.success(n > 0 ? `Создано тестовых карточек: ${n}` : 'Тестовые карточки уже созданы');
                } catch {
                  toast.error('Не удалось создать тестовые карточки');
                } finally {
                  setSeeding(false);
                }
              }}
            >
              Тестовые карточки
            </Button>
            <Button size="sm" onClick={() => setFormOpen(true)}>
              <Plus className="h-3.5 w-3.5 mr-1.5" /> Новый договор
            </Button>
          </>
        )}
      </div>


      {/* Board — mirrors the Projects kanban visual language */}
      <div className="flex gap-3 pb-2 flex-1 min-h-0 overflow-x-auto overflow-y-hidden scrollbar-thin">
        {MONTHLY_COLUMNS.map((col) => {
          const list = byColumn[col.key] ?? [];
          return (
            <div
              key={col.key}
              className="flex flex-col min-w-[250px] w-[250px] rounded-xl bg-kanban-bg"
            >
              {/* Column header */}
              <div className="flex items-center justify-between px-3 py-3">
                <div className="flex items-center gap-2">
                  <h3 className="typo-section-label">{col.title}</h3>
                  <span
                    className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground font-medium"
                    style={{ fontSize: '14px' }}
                  >
                    {list.length}
                  </span>
                </div>
              </div>

              {/* Cards */}
              <div className="flex-1 px-2 pb-2 space-y-2 overflow-y-auto min-h-0 scrollbar-thin">
                {list.map((p) => {
                  const daysToEnd = p.contract_end_date ? daysUntil(p.contract_end_date) : null;
                  const showRenewal = daysToEnd !== null && daysToEnd <= 45 && daysToEnd > 0;
                  const openCycle = [...p.cycles].reverse().find((c) => !c.survey?.submitted_at);
                  const isTerminal = p.status === 'completed' || p.status === 'archived';
                  const isDraft = ['cp', 'contract_draft', 'draft'].includes(p.status);
                  const last = p.cycles[p.cycles.length - 1];
                  const cycleDone = p.status === 'recurring' && isCurrentCycleDone(p);
                  const hasCritical = monthlyManualTasksApi.hasCritical(p.id);
                  const nextBillingLabel = cycleDone
                    ? getNextBillingDate(p).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })
                    : null;

                  // Rough progress across the active columns (work_start→payment)
                  const columnsOrder: typeof p.status[] = ['work_start', 'recurring', 'payment'];
                  const idx = columnsOrder.indexOf(p.status);
                  const progress = isTerminal
                    ? 100
                    : idx < 0
                      ? 0
                      : Math.round(((idx + 1) / columnsOrder.length) * 100);

                  return (
                    <div
                      key={p.id}
                      onClick={() => setSheetId(p.id)}
                      className={cn(
                        'bg-card rounded-xl border border-kanban-card-border cursor-pointer',
                        'hover:border-kanban-card-hover transition-colors select-none',
                        'flex overflow-hidden',
                        cycleDone && 'opacity-80',
                        hasCritical && 'border-status-error/60 ring-1 ring-status-error/30',
                      )}
                    >
                      {/* Left stripe: force-majeure / критическая задача = red, otherwise primary/40 */}
                      {!isTerminal && (
                        <div
                          className={cn(
                            'w-1 shrink-0 rounded-l-xl',
                            p.force_majeure || hasCritical ? 'bg-status-error' : 'bg-primary/40',
                          )}
                        />
                      )}


                      <div className="flex-1 p-3.5 min-w-0">
                        {/* Progress bar */}
                        {!isTerminal && !isDraft && (
                          <div className="w-full h-1 rounded-full bg-muted mb-3 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-primary transition-all duration-500"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        )}


                        {/* Cycle done indicator */}
                        {cycleDone && (
                          <div className="mb-2 inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-emerald-500/10 text-emerald-700 typo-descriptor font-medium">
                            <span>✓ Цикл выполнен</span>
                            <span className="text-muted-foreground font-normal">· след. биллинг {nextBillingLabel}</span>
                          </div>
                        )}

                        {/* Title */}
                        <h4 className="typo-text font-medium text-card-foreground leading-tight line-clamp-2 mb-1.5">
                          {p.title}
                        </h4>

                        {/* Client */}
                        <div className="typo-descriptor text-muted-foreground truncate mb-3">
                          {p.client_name}
                        </div>

                        {/* Meta line */}
                        {!isDraft && (
                          <>
                            <div className="typo-descriptor text-muted-foreground truncate mb-2">
                              {p.addresses.length} адрес
                              {p.addresses.length === 1
                                ? ''
                                : p.addresses.length < 5
                                  ? 'а'
                                  : 'ов'}{' '}
                              · {new Intl.NumberFormat('ru-RU').format(p.monthly_amount)} ₽/мес
                            </div>
                            <div className="mb-3 flex flex-wrap items-center gap-1.5">
                              {paymentBadge(p.payment_status)}
                              
                            </div>
                          </>
                        )}


                        {/* Приостановка / расторжение договора */}
                        {(p.lifecycle_state ?? 'active') !== 'active' && (
                          <div className={cn(
                            'flex items-center gap-1.5 mb-3 px-2 py-1.5 rounded-lg typo-descriptor font-medium',
                            p.lifecycle_state === 'suspended'
                              ? 'bg-status-warning-bg text-status-warning'
                              : 'bg-status-error/10 text-status-error',
                          )}>
                            <PauseCircle size={13} className="shrink-0" />
                            <span className="truncate">
                              {MONTHLY_LIFECYCLE_LABELS[p.lifecycle_state ?? 'active']}
                            </span>
                          </div>
                        )}

                        {/* Критическая задача */}
                        {hasCritical && !p.force_majeure && (
                          <div className="flex items-center gap-1.5 mb-3 px-2 py-1.5 rounded-lg bg-status-error/10 text-status-error typo-descriptor font-medium">
                            <AlertTriangle size={13} className="shrink-0" />
                            <span className="truncate">Критическая задача</span>
                          </div>
                        )}

                        {/* Force-majeure banner */}
                        {p.force_majeure && (
                          <div className="flex items-center gap-1.5 mb-3 px-2 py-1.5 rounded-lg bg-status-error/10 text-status-error typo-descriptor font-medium">
                            <AlertTriangle size={13} className="shrink-0" />
                            <span className="truncate">Форс-мажор</span>
                          </div>
                        )}

                        {/* Renewal reminder */}
                        {showRenewal && (
                          <div className="flex items-center gap-1.5 mb-3 px-2 py-1.5 rounded-lg bg-muted/60 typo-descriptor text-muted-foreground">
                            <span className="truncate">Договор истекает через {daysToEnd} дн.</span>
                            {canManage && (
                              <Button
                                variant="link"
                                size="sm"
                                className="h-auto p-0 shrink-0"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  monthlyApi.renew(p.id);
                                  toast.success('Создано перезаключение');
                                }}
                              >
                                перезаключить
                              </Button>
                            )}
                          </div>
                        )}

                        {/* Last cycle strip */}
                        {last && (
                          <div className="flex items-center gap-2 mb-3 px-2 py-1.5 rounded-lg bg-muted/60 typo-descriptor text-muted-foreground">
                            <span className="shrink-0">
                              {String(last.period_month).padStart(2, '0')}.{last.period_year}
                            </span>
                            <span className="truncate">
                              {last.survey?.submitted_at
                                ? '✓ ТО'
                                : !p.is_channel_only
                                  ? 'ТО не сдано'
                                  : ''}
                              {last.paid ? ' · ✓ оплачено' : ' · оплата ждём'}
                            </span>
                          </div>
                        )}

                        {/* Actions */}
                        <div
                          className="flex flex-wrap gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {isEngineer && openCycle && !p.is_channel_only && (

                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() =>
                                openCycle.is_first && !p.primary_survey
                                  ? setFullSurvey(p)
                                  : setShortSurvey({ p, c: openCycle })
                              }
                            >
                              {openCycle.is_first && !p.primary_survey
                                ? 'Первичная анкета'
                                : 'Отчёт по циклу'}
                            </Button>
                          )}
                          {canManage && last && !last.paid && !cycleDone && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() => monthlyApi.markPaid(p.id, last.id)}
                            >
                              Отметить оплату
                            </Button>
                          )}
                          {canManage && !isTerminal && !isDraft && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 text-xs"
                              onClick={() => monthlyApi.toggleForceMajeure(p.id)}
                            >
                              <AlertTriangle className="h-3 w-3 mr-1" />
                              {p.force_majeure ? 'Снять ФМ' : 'Форс-мажор'}
                            </Button>
                          )}
                          {canManage && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 text-xs text-destructive hover:text-destructive"
                              onClick={() => {
                                if (confirm('Удалить проект?')) monthlyApi.remove(p.id);
                              }}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {list.length === 0 && (
                  <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                    <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-2">
                      <span className="text-lg">📋</span>
                    </div>
                    <p className="typo-descriptor">Пусто</p>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>


      {formOpen && (
        <DeferredPanel message="Открываем форму…">
          <MonthlyProjectWizard open onOpenChange={setFormOpen} />
        </DeferredPanel>
      )}
      {sheetId && (
        <DeferredPanel message="Открываем услугу…">
          <MonthlyProjectSheet
            project={projects.find((p) => p.id === sheetId) ?? null}
            open
            onOpenChange={(v) => !v && setSheetId(null)}
          />
        </DeferredPanel>
      )}
      {shortSurvey && (
        <EngineerShortSurveyModal
          open
          onOpenChange={(v) => !v && setShortSurvey(null)}
          project={shortSurvey.p}
          cycle={shortSurvey.c}
        />
      )}
      {fullSurvey && (
        <EngineerFullSurveyModal
          open
          onOpenChange={(v) => !v && setFullSurvey(null)}
          project={fullSurvey}
        />
      )}
    </div>
  );
}
