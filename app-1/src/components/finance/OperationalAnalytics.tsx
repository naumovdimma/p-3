import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from '@/lib/router-compat';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import {
  ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig,
} from '@/components/ui/chart';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from 'recharts';
import { cn } from '@/lib/utils';
import {
  Briefcase, AlertTriangle, ListChecks, Repeat, ShieldCheck, TrendingUp, RefreshCw,
} from 'lucide-react';
import { projectsApi } from '@/services/api';
import { monthlyApi, refreshMonthly, subscribeMonthly } from '@/services/monthly-projects';
import { generateAllProjectTasks } from '@/types/project-tasks';
import { generateMonthlyProjectTasks } from '@/services/monthly-tasks';
import { getTaskStatusOverrides } from '@/services/task-status-overrides';
import { useRole, ROLE_LABELS, type UserRole } from '@/contexts/RoleContext';
import { useAuth } from '@/contexts/AuthContext';
import type { Project } from '@/types/project';
import type { MonthlyProject } from '@/types/monthly-project';
import { COLUMN_LABELS } from '@/types/kanban-guards';
import {
  buildFunnel, buildRisks, buildWorkload, buildProfitability, buildKPI, buildAftercareStats,
  buildBgRegistry, buildMonthlyStats, fmtRub, fmtShort, RISK_KIND_LABELS, type RiskRow,
} from '@/services/operational-analytics';
import type { BankGuaranteeStatus } from '@/types/project';

const BG_REGISTRY_STATUS: Record<BankGuaranteeStatus, string> = {
  none: 'Не запрошена',
  requested: 'Запрошена',
  received: 'Получена',
  rejected: 'Отказ банка',
  expired: 'Истекла',
};

function dateRu(d?: string) {
  return d ? new Date(d).toLocaleDateString('ru-RU') : '—';
}

function daysLabel(days: number) {
  if (days < 0) return `просрочено на ${Math.abs(days)} дн.`;
  if (days === 0) return 'сегодня';
  return `через ${days} дн.`;
}

/** Роли, которым доступны деньги: суммы КП, закупка, маржа, MRR. */
const FINANCE_ROLES: UserRole[] = [
  'director', 'deputy_director', 'chief_accountant', 'accountant', 'admin', 'head_manager',
];

/** Роли, которые видят всю компанию. Остальные — только свои объекты. */
const FULL_SCOPE_ROLES: UserRole[] = [
  'director', 'deputy_director', 'tech_director', 'admin', 'chief_accountant', 'accountant', 'head_manager',
];

/** Роли, которым воронка продаж не релевантна. */
const FUNNEL_ROLES: UserRole[] = [
  'director', 'deputy_director', 'head_manager', 'object_manager', 'tender_specialist', 'admin',
];




const FUNNEL_CHART_CONFIG = {
  count: { label: 'Проектов', color: 'hsl(var(--primary))' },
} satisfies ChartConfig;

const PAYMENT_CHART_CONFIG = {
  paid: { label: 'Оплачено', color: 'hsl(var(--status-success))' },
  unpaid: { label: 'Ожидает', color: 'hsl(var(--status-warning))' },
  overdue: { label: 'Просрочено', color: 'hsl(var(--status-error))' },
} satisfies ChartConfig;

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 typo-descriptor text-muted-foreground">
      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
      {label}
    </span>
  );
}


export function OperationalAnalytics() {
  const navigate = useNavigate();
  const { role } = useRole();
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [monthly, setMonthly] = useState<MonthlyProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  const showMoney = !role || FINANCE_ROLES.includes(role);
  const showFunnel = !role || FUNNEL_ROLES.includes(role);
  const fullScope = !role || FULL_SCOPE_ROLES.includes(role);

  const [unavailable, setUnavailable] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.allSettled([projectsApi.getAll(), refreshMonthly()]).then(([p, m]) => {
      if (!active) return;
      const missing: string[] = [];
      if (p.status === 'fulfilled') setProjects(p.value);
      else { setProjects([]); missing.push('проекты'); }
      if (m.status === 'fulfilled') setMonthly(m.value);
      else { setMonthly([]); missing.push('договоры'); }
      setUnavailable(missing);
      setLoading(false);
    });
    return () => { active = false; };
  }, [tick]);
  useEffect(() => subscribeMonthly(() => setMonthly(monthlyApi.list())), []);

  /** «Мои объекты»: проект/ТО, где текущий сотрудник указан в команде. */
  const isMine = useCallback((p: Project): boolean => {
    if (!user) return false;
    const values = Object.values(p.assignees || {});
    return values.some((a) => {
      const emp = a as { id?: string | number; name?: string; email?: string } | undefined;
      if (!emp) return false;
      if (user.employee_id && String(emp.id) === String(user.employee_id)) return true;
      if (user.email && emp.email && emp.email.toLowerCase() === user.email.toLowerCase()) return true;
      return !!user.name && emp.name === user.name;
    });
  }, [user]);

  const scoped = useMemo(() => {
    if (fullScope) return { projects, monthly };
    return {
      projects: projects.filter(isMine),
      monthly: monthly.filter((m) =>
        (user?.employee_id && String(m.engineer_id) === String(user.employee_id))
        || (!!user?.name && m.engineer_name === user.name),
      ),
    };
  }, [projects, monthly, fullScope, user, isMine]);

  const data = useMemo(() => {
    const overrides = getTaskStatusOverrides();
    const allTasks = [
      ...generateAllProjectTasks(scoped.projects),
      ...generateMonthlyProjectTasks(scoped.monthly),
    ].map((t) => (overrides[t.id] ? { ...t, status: overrides[t.id] } : t));

    // Исполнительские роли видят загрузку только по своей роли.
    // В шаблонах задач роль записана человекочитаемой подписью, поэтому сверяем и её.
    const roleLabel = role ? ROLE_LABELS[role] : undefined;
    const tasks = fullScope
      ? allTasks
      : allTasks.filter((t) => !role || t.assignee_role === role || t.assignee_role === roleLabel);
    const risks = buildRisks(scoped.projects, scoped.monthly);
    return {
      tasks,
      risks,
      funnel: buildFunnel(scoped.projects),
      workload: buildWorkload(tasks, scoped.projects, new Date(), scoped.monthly),
      profit: buildProfitability(scoped.projects),
      kpi: buildKPI(scoped.projects, scoped.monthly, tasks, risks),
      aftercare: buildAftercareStats(scoped.projects),
      bgRegistry: buildBgRegistry(scoped.projects),
      monthlyStats: buildMonthlyStats(scoped.monthly),
    };
  }, [scoped, fullScope, role]);


  const { kpi, funnel, risks, workload, profit, aftercare, bgRegistry, monthlyStats } = data;

  const allKpiCards = [
    { key: 'active', label: 'Активных проектов', value: String(kpi.activeProjects), hint: `${kpi.wonThisMonth} до договора за месяц`, icon: Briefcase, color: 'text-primary', bg: 'bg-primary/10' },
    { key: 'conv', label: 'Конверсия в договор', value: `${kpi.conversionToContract}%`, hint: `цикл сделки ~${kpi.avgSalesCycleDays} дн.`, icon: TrendingUp, color: 'text-[hsl(var(--status-success))]', bg: 'bg-[hsl(var(--status-success-bg))]', money: false, funnelOnly: true },
    { key: 'overdue', label: 'Просрочек', value: String(kpi.overdueCount), hint: 'сроки, поставка, оплата', icon: AlertTriangle, color: 'text-[hsl(var(--status-error))]', bg: 'bg-[hsl(var(--status-error-bg))]' },
    { key: 'tasks', label: 'Открытых задач', value: String(kpi.openTasks), hint: `${kpi.blockingTasks} блокирующих`, icon: ListChecks, color: 'text-[hsl(var(--status-info))]', bg: 'bg-[hsl(var(--status-info-bg))]' },
    { key: 'mrr', label: 'Ежемесячно по ТО', value: fmtShort(kpi.monthlyRecurring), hint: `${kpi.monthlyActive} действующих договоров`, icon: Repeat, color: 'text-[hsl(var(--status-info))]', bg: 'bg-[hsl(var(--status-info-bg))]', money: true },
    { key: 'bg', label: 'Действующие БГ', value: String(kpi.bgActiveCount), hint: `${fmtShort(kpi.bgActiveAmount)} обязательств${kpi.bgAttention ? `, ${kpi.bgAttention} требуют внимания` : ''}`, icon: ShieldCheck, color: 'text-primary', bg: 'bg-primary/10', money: true },
    { key: 'claims', label: 'Гарантийных обращений', value: String(kpi.warrantyClaims), hint: `${aftercare.claimsOpen} открытых`, icon: ShieldCheck, color: 'text-[hsl(var(--status-warning))]', bg: 'bg-[hsl(var(--status-warning-bg))]' },
  ];

  const kpiCards = allKpiCards.filter((c) => {
    if (c.money && !showMoney) return false;
    if (c.funnelOnly && !showFunnel) return false;
    return true;
  });

  const maxFunnel = Math.max(1, ...funnel.map((f) => f.count));







  const paymentChart = useMemo(() => ([
    { key: 'paid', name: 'Оплачено', value: monthlyStats.paidCount, color: 'hsl(var(--status-success))' },
    { key: 'unpaid', name: 'Ожидает', value: monthlyStats.unpaidCount, color: 'hsl(var(--status-warning))' },
    { key: 'overdue', name: 'Просрочено', value: monthlyStats.overdueCount, color: 'hsl(var(--status-error))' },
  ].filter((s) => s.value > 0)), [monthlyStats]);


  /** Переход сразу в карточку конкретного проекта / договора ТО. */
  const openProject = (id: string) => navigate(`/projects?project=${encodeURIComponent(id)}`);
  const openMonthly = (id: string) => navigate(`/monthly?monthlyProject=${encodeURIComponent(id)}`);
  const openEntity = (r: RiskRow) => (r.isMonthly ? openMonthly(r.entityId) : openProject(r.entityId));
  /** Переход в задачи с фильтром по сотруднику и роли в задаче. */
  const openWorkload = (name: string, roleInTask: string) => {
    const params = new URLSearchParams({ role: roleInTask });
    if (name && name !== 'Не назначен') params.set('assignee', name);
    else params.set('assignee', 'Не назначен');
    navigate(`/tasks?${params.toString()}`);
  };


  return (
    <div className="space-y-8">
      {/* Заголовок с обновлением */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="typo-h2">Операционные показатели</h2>
          {!fullScope && (
            <span className="status-chip text-muted-foreground bg-muted">Только мои объекты</span>
          )}
        </div>
        <Button variant="outline" size="sm" onClick={() => setTick((t) => t + 1)} disabled={loading}>
          <RefreshCw size={14} className={cn(loading && 'animate-spin')} />
          Обновить
        </Button>
      </div>

      {unavailable.length > 0 && (
        <p role="status" className="text-sm text-muted-foreground">
          Показатели неполные. Не удалось загрузить {unavailable.join(' и ')}.
        </p>
      )}

      {/* KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpiCards.map((c) => (
          <Card key={c.label} className="shadow-none relative overflow-hidden transition-colors hover:border-primary/40">
            <span className={cn('absolute left-0 top-0 h-full w-1', c.bg)} />
            <CardContent className="p-4 pl-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="typo-descriptor text-muted-foreground">{c.label}</span>
                <span className={cn('rounded-md p-1.5', c.bg)}><c.icon size={16} className={c.color} /></span>
              </div>
              <div className={cn('typo-h2 tabular-nums', c.color)}>{c.value}</div>
              <div className="typo-descriptor text-muted-foreground">{c.hint}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Воронка */}
      {showFunnel && (
      <div className="space-y-3">
        <h2 className="typo-h2">Воронка по этапам</h2>
        <Card className="shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="typo-h3">Распределение проектов по этапам</CardTitle>
            <p className="typo-descriptor text-muted-foreground">Показывает, на каком этапе задерживаются проекты.</p>
          </CardHeader>
          <CardContent className="pt-0 space-y-4">
            {funnel.map((f, i) => (
              <div key={f.column} className="space-y-1.5">
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 typo-descriptor tabular-nums text-primary">{i + 1}</span>
                  <span className="typo-text font-medium flex-1 truncate">{f.label}</span>
                  <span className="typo-h3 tabular-nums">{f.count}</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${Math.round((f.count / maxFunnel) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardContent className="p-0">

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Этап</TableHead>
                  <TableHead className="w-[30%]">Проектов</TableHead>
                  {showMoney && <TableHead className="text-center">Сумма КП</TableHead>}
                  <TableHead className="text-center">Конверсия дальше</TableHead>
                  <TableHead className="text-center">Средний возраст</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {funnel.map((f) => (
                  <TableRow key={f.column}>
                    <TableCell className="typo-text font-medium">{f.label}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="h-2 rounded-full bg-primary/70" style={{ width: `${(f.count / maxFunnel) * 100}%`, minWidth: f.count ? 8 : 0 }} />
                        <span className="typo-text tabular-nums">{f.count}</span>
                      </div>
                    </TableCell>
                    {showMoney && (
                      <TableCell className="text-center typo-text tabular-nums">{f.amount ? fmtShort(f.amount) : '—'}</TableCell>
                    )}
                    <TableCell className="text-center">
                      <span className={cn('status-chip', f.conversion >= 70
                        ? 'text-[hsl(var(--status-success))] bg-[hsl(var(--status-success-bg))]'
                        : f.conversion >= 40
                          ? 'text-[hsl(var(--status-warning))] bg-[hsl(var(--status-warning-bg))]'
                          : 'text-[hsl(var(--status-error))] bg-[hsl(var(--status-error-bg))]')}>
                        {f.conversion}%
                      </span>
                    </TableCell>
                    <TableCell className="text-center typo-descriptor">{f.count ? `${f.avgAgeDays} дн.` : '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
      )}

      {/* Ежемесячные услуги */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="typo-h2">Ежемесячные услуги (ТО и каналы связи)</h2>
          <Button variant="ghost" size="sm" onClick={() => navigate('/monthly')}>Открыть доску</Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {[
            showMoney && { label: 'MRR (в месяц)', value: fmtShort(monthlyStats.mrr), hint: `${monthlyStats.activeCount} на обслуживании` },
            { label: 'Объектов на ТО', value: String(monthlyStats.objectsCount), hint: `${monthlyStats.inPipeline} договоров в подготовке` },
            showMoney && { label: 'Средний чек', value: fmtShort(monthlyStats.avgTicket), hint: 'на договор в месяц' },
            showMoney && { label: 'Дебиторка', value: fmtShort(monthlyStats.overdueAmount), hint: `${monthlyStats.overdueCount} просроченных оплат` },
            { label: 'Перезаключение', value: String(monthlyStats.renewalsSoon), hint: 'договоров истекает ≤ 45 дн.' },
            { label: 'Требуют внимания', value: String(monthlyStats.forceMajeureCount + monthlyStats.suspendedCount + monthlyStats.openIncidents), hint: `${monthlyStats.forceMajeureCount} форс-мажор · ${monthlyStats.suspendedCount} приостановлено · ${monthlyStats.openIncidents} АВР` },
          ].filter(Boolean).map((c) => {
            const card = c as { label: string; value: string; hint: string };
            return (
              <Card key={card.label} className="shadow-none">
                <CardContent className="p-4 space-y-1.5">
                  <span className="typo-descriptor text-muted-foreground">{card.label}</span>
                  <div className="typo-h2 tabular-nums">{card.value}</div>
                  <div className="typo-descriptor text-muted-foreground">{card.hint}</div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {paymentChart.length > 0 && (
            <Card className="shadow-none">
              <CardHeader className="pb-2"><CardTitle className="typo-h3">Оплаты по договорам ТО</CardTitle></CardHeader>
              <CardContent className="pt-0">
                <ChartContainer config={PAYMENT_CHART_CONFIG} className="h-[220px] w-full">
                  <PieChart>
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Pie data={paymentChart} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
                      {paymentChart.map((s) => <Cell key={s.key} fill={s.color} />)}
                    </Pie>
                  </PieChart>
                </ChartContainer>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  {paymentChart.map((s) => <LegendDot key={s.key} color={s.color} label={`${s.name} — ${s.value}`} />)}
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="shadow-none">
            <CardHeader className="pb-2"><CardTitle className="typo-h3">По этапам</CardTitle></CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Этап</TableHead>
                    <TableHead className="text-center">Договоров</TableHead>
                    {showMoney && <TableHead className="text-center">Сумма/мес</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {monthlyStats.stages.map((s) => (
                    <TableRow key={s.key}>
                      <TableCell className="typo-text font-medium">{s.label}</TableCell>
                      <TableCell className="text-center typo-text tabular-nums">{s.count}</TableCell>
                      {showMoney && (
                        <TableCell className="text-center typo-text tabular-nums">{s.amount ? fmtShort(s.amount) : '—'}</TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardHeader className="pb-2"><CardTitle className="typo-h3">Текущий расчётный месяц</CardTitle></CardHeader>
            <CardContent className="p-4 pt-2">
              <div className="grid grid-cols-2 gap-x-4 gap-y-4">
                {/* Циклов открыто */}
                <div className="flex flex-col gap-0.5">
                  <span className="typo-descriptor text-muted-foreground">Циклов открыто</span>
                  <span className="typo-h2 tabular-nums text-foreground">{monthlyStats.cyclesThisMonth}</span>
                </div>
                {/* ТО подтверждено */}
                <div className="flex flex-col gap-0.5">
                  <span className="typo-descriptor text-muted-foreground">ТО подтверждено</span>
                  <span className="typo-h2 tabular-nums text-foreground">
                    <span className="text-primary">{monthlyStats.cyclesConfirmedThisMonth}</span>
                    <span className="typo-descriptor text-muted-foreground"> из {monthlyStats.cyclesThisMonth}</span>
                  </span>
                </div>
                {/* Оплачено */}
                {showMoney && (
                  <div className="flex flex-col gap-0.5">
                    <span className="typo-descriptor text-muted-foreground">Оплачено</span>
                    <span className="typo-h2 tabular-nums text-status-success">
                      {fmtRub(monthlyStats.cyclesPaidAmount)}
                    </span>
                    <span className="typo-descriptor text-muted-foreground">{monthlyStats.cyclesPaidThisMonth} циклов</span>
                  </div>
                )}
                {/* Ожидается */}
                {showMoney && (
                  <div className="flex flex-col gap-0.5">
                    <span className="typo-descriptor text-muted-foreground">Ожидается</span>
                    <span className="typo-h2 tabular-nums text-status-warning">
                      {fmtRub(monthlyStats.cyclesExpectedAmount)}
                    </span>
                  </div>
                )}
              </div>

              {/* Статусы оплаты — акцентные счётчики */}
              <div className="mt-4 pt-3 border-t border-border">
                <span className="typo-descriptor text-muted-foreground block mb-2">Статусы оплаты</span>
                <div className="grid grid-cols-3 gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="typo-h2 tabular-nums text-status-success">{monthlyStats.paidCount}</span>
                    <span className="typo-descriptor text-muted-foreground">оплачено</span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="typo-h2 tabular-nums text-status-warning">{monthlyStats.unpaidCount}</span>
                    <span className="typo-descriptor text-muted-foreground">ожидает</span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="typo-h2 tabular-nums text-status-error">{monthlyStats.overdueCount}</span>
                    <span className="typo-descriptor text-muted-foreground">просрочено</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="shadow-none">
          <CardContent className="p-0">
            {monthlyStats.contracts.length === 0 ? (
              <div className="p-6 typo-text text-muted-foreground">Договоров на ежемесячные услуги нет</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Договор ТО</TableHead>
                    <TableHead>Заказчик</TableHead>
                    <TableHead className="text-center">Объектов</TableHead>
                    <TableHead>Этап</TableHead>
                    {showMoney && <TableHead className="text-center">Тариф/мес</TableHead>}
                    <TableHead className="text-center">Оплата</TableHead>
                    <TableHead>Инженер</TableHead>
                    <TableHead className="text-center">Договор до</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {monthlyStats.contracts.slice(0, 15).map((c) => (
                    <TableRow key={c.id} className="cursor-pointer" onClick={() => openMonthly(c.id)}>
                      <TableCell className="typo-text font-medium">
                        {c.title}
                        {c.lifecycle !== 'active' && (
                          <span className="ml-2 status-chip text-[hsl(var(--status-warning))] bg-[hsl(var(--status-warning-bg))]">
                            {c.lifecycle === 'suspended' ? 'Приостановлен' : 'Расторгнут'}
                          </span>
                        )}
                        {c.forceMajeure && (
                          <span className="ml-2 status-chip text-[hsl(var(--status-error))] bg-[hsl(var(--status-error-bg))]">Форс-мажор</span>
                        )}
                      </TableCell>
                      <TableCell className="typo-descriptor">{c.client}</TableCell>
                      <TableCell className="text-center typo-text tabular-nums">{c.objects}</TableCell>
                      <TableCell className="typo-descriptor">{c.statusLabel}</TableCell>
                      {showMoney && (
                        <TableCell className="text-center typo-text tabular-nums">{c.amount ? fmtRub(c.amount) : '—'}</TableCell>
                      )}
                      <TableCell className="text-center">
                        <span className={cn('status-chip', c.paymentStatus === 'paid'
                          ? 'text-[hsl(var(--status-success))] bg-[hsl(var(--status-success-bg))]'
                          : c.paymentStatus === 'overdue'
                            ? 'text-[hsl(var(--status-error))] bg-[hsl(var(--status-error-bg))]'
                            : 'text-[hsl(var(--status-warning))] bg-[hsl(var(--status-warning-bg))]')}>
                          {c.paymentStatus === 'paid' ? 'Оплачено' : c.paymentStatus === 'overdue' ? 'Просрочено' : 'Ожидает'}
                        </span>
                      </TableCell>
                      <TableCell className="typo-descriptor">{c.engineer || '—'}</TableCell>
                      <TableCell className="text-center typo-descriptor tabular-nums">
                        {dateRu(c.contractEnd)}
                        {c.daysToEnd !== undefined && c.daysToEnd <= 45 && (
                          <span className="ml-1 text-[hsl(var(--status-warning))]">({daysLabel(c.daysToEnd)})</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Просрочки и риски */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="typo-h2">Просрочки и риски</h2>
          <span className="typo-descriptor text-muted-foreground">
            {risks.filter((r) => r.level === 'overdue').length} просрочено · {risks.filter((r) => r.level === 'soon').length} на контроле
          </span>
        </div>
        <Card className="shadow-none">
          <CardContent className="p-0">
            {risks.length === 0 ? (
              <div className="p-6 typo-text text-muted-foreground">Просрочек и приближающихся сроков нет</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Тип</TableHead>
                    <TableHead>Объект / проект</TableHead>
                    <TableHead>Что требуется</TableHead>
                    <TableHead>Дата</TableHead>
                    <TableHead>Срок</TableHead>
                    <TableHead>Ответственный</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {risks.slice(0, 25).map((r) => (
                    <TableRow key={r.id} className="cursor-pointer" onClick={() => openEntity(r)}>
                      <TableCell className="typo-descriptor">{RISK_KIND_LABELS[r.kind]}</TableCell>
                      <TableCell className="typo-text font-medium">{r.entity}</TableCell>
                      <TableCell className="typo-text">{r.what}</TableCell>
                      <TableCell className="typo-descriptor tabular-nums">{dateRu(r.date)}</TableCell>
                      <TableCell>
                        <span className={cn('status-chip', r.level === 'overdue'
                          ? 'text-[hsl(var(--status-error))] bg-[hsl(var(--status-error-bg))]'
                          : 'text-[hsl(var(--status-warning))] bg-[hsl(var(--status-warning-bg))]')}>
                          {daysLabel(r.days)}
                        </span>
                      </TableCell>
                      <TableCell className="typo-descriptor">{r.owner || '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Загрузка команды */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="typo-h2">{fullScope ? 'Загрузка команды' : 'Моя загрузка'}</h2>
          <span className="typo-descriptor text-muted-foreground">
            Открытых задач: {workload.reduce((s, w) => s + w.total, 0)}
          </span>
        </div>
        {workload.length === 0 ? (
          <Card className="shadow-none">
            <CardContent className="p-6 typo-text text-muted-foreground">Открытых задач нет</CardContent>
          </Card>
        ) : (
          <Card className="shadow-none">
            <CardContent className="p-0">

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Сотрудник</TableHead>
                      <TableHead>Роль в задаче</TableHead>
                      <TableHead className="text-center">К выполнению</TableHead>
                      <TableHead className="text-center">В работе</TableHead>
                      <TableHead className="text-center">Просрочено</TableHead>
                      <TableHead className="text-center">Блокирующих</TableHead>
                      <TableHead className="text-center">Проектов</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {workload.map((w) => (
                      <TableRow
                        key={w.key}
                        className="cursor-pointer"
                        onClick={() => openWorkload(w.name, w.role)}
                      >
                        <TableCell className="typo-text font-medium">
                          {w.name === 'Не назначен'
                            ? <span className="text-muted-foreground">Не назначен</span>
                            : w.name}
                        </TableCell>
                        <TableCell className="typo-descriptor">
                          {ROLE_LABELS[w.role as UserRole] || w.role}
                        </TableCell>
                        <TableCell className="text-center typo-text tabular-nums">{w.todo}</TableCell>
                        <TableCell className="text-center typo-text tabular-nums">{w.inProgress}</TableCell>
                        <TableCell className="text-center tabular-nums">
                          {w.overdue > 0
                            ? <span className="status-chip text-[hsl(var(--status-error))] bg-[hsl(var(--status-error-bg))]">{w.overdue}</span>
                            : <span className="typo-text text-muted-foreground">0</span>}
                        </TableCell>
                        <TableCell className="text-center typo-text tabular-nums">{w.blocking}</TableCell>
                        <TableCell className="text-center typo-descriptor tabular-nums">{w.projects}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
            </CardContent>
          </Card>

        )}
      </div>


      {/* Маржинальность */}
      {showMoney && (
      <div className="space-y-3">
        <h2 className="typo-h2">Маржинальность проектов</h2>
        <Card className="shadow-none">
          <CardContent className="p-0">
            {profit.length === 0 ? (
              <div className="p-6 typo-text text-muted-foreground">Нет проектов с зафиксированной суммой КП или закупки</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Проект</TableHead>
                    <TableHead>Заказчик</TableHead>
                    <TableHead>Этап</TableHead>
                    <TableHead className="text-center">Сумма КП</TableHead>
                    <TableHead className="text-center">Закупка</TableHead>
                    <TableHead className="text-center">Комиссия БГ</TableHead>
                    <TableHead className="text-center">Маржа</TableHead>
                    <TableHead className="text-center">%</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {profit.slice(0, 15).map((r) => (
                    <TableRow key={r.id} className="cursor-pointer" onClick={() => openProject(r.id)}>
                      <TableCell className="typo-text font-medium">{r.title}</TableCell>
                      <TableCell className="typo-descriptor">{r.client}</TableCell>
                      <TableCell className="typo-descriptor">{COLUMN_LABELS[r.column]}</TableCell>
                      <TableCell className="text-center typo-text tabular-nums">{fmtRub(r.revenue)}</TableCell>
                      <TableCell className="text-center typo-text tabular-nums">{r.purchase ? fmtRub(r.purchase) : '—'}</TableCell>
                      <TableCell className="text-center typo-text tabular-nums text-muted-foreground">{r.bgCommission ? fmtRub(r.bgCommission) : '—'}</TableCell>
                      <TableCell className="text-center typo-text tabular-nums">{fmtRub(r.margin)}</TableCell>
                      <TableCell className="text-center">
                        <span className={cn('status-chip', r.marginPercent >= 25
                          ? 'text-[hsl(var(--status-success))] bg-[hsl(var(--status-success-bg))]'
                          : r.marginPercent >= 10
                            ? 'text-[hsl(var(--status-warning))] bg-[hsl(var(--status-warning-bg))]'
                            : 'text-[hsl(var(--status-error))] bg-[hsl(var(--status-error-bg))]')}>
                          {r.marginPercent}%
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
      )}

      {/* Реестр банковских гарантий */}
      {showMoney && bgRegistry.length > 0 && (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="typo-h2">Реестр банковских гарантий</h2>
          <span className="typo-descriptor text-muted-foreground">
            Обязательства: {fmtRub(kpi.bgActiveAmount)} · комиссии: {fmtRub(kpi.bgCommissionTotal)}
          </span>
        </div>
        <Card className="shadow-none">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Проект</TableHead>
                  <TableHead>Банк / № БГ</TableHead>
                  <TableHead>Закупка</TableHead>
                  <TableHead className="text-center">Сумма</TableHead>
                  <TableHead className="text-center">Комиссия</TableHead>
                  <TableHead className="text-center">Действует до</TableHead>
                  <TableHead className="text-center">Статус</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bgRegistry.map((b) => (
                  <TableRow
                    key={b.projectId}
                    className="cursor-pointer"
                    onClick={() => openProject(b.projectId)}
                  >
                    <TableCell className="typo-text font-medium">
                      {b.title}
                      <div className="typo-descriptor text-muted-foreground">{b.client}</div>
                    </TableCell>
                    <TableCell className="typo-descriptor">
                      {b.bank || '—'}
                      {b.number && <div className="text-muted-foreground">№ {b.number}</div>}
                    </TableCell>
                    <TableCell className="typo-descriptor text-muted-foreground">{b.tenderNumber || '—'}</TableCell>
                    <TableCell className="text-center typo-text tabular-nums">{fmtRub(b.amount)}</TableCell>
                    <TableCell className="text-center typo-text tabular-nums text-muted-foreground">
                      {b.commission ? `${fmtRub(b.commission)} (${b.commissionPercent}%)` : '—'}
                    </TableCell>
                    <TableCell className="text-center typo-descriptor">
                      {dateRu(b.validUntil)}
                      {b.daysLeft !== undefined && !b.returned && (
                        <div className={cn(
                          b.daysLeft < 0 ? 'text-[hsl(var(--status-error))]'
                            : b.daysLeft <= 30 ? 'text-[hsl(var(--status-warning))]' : 'text-muted-foreground',
                        )}>
                          {daysLabel(b.daysLeft)}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      <span className={cn('status-chip',
                        b.returned ? 'text-muted-foreground bg-muted'
                          : b.attention ? 'text-[hsl(var(--status-warning))] bg-[hsl(var(--status-warning-bg))]'
                            : 'text-[hsl(var(--status-success))] bg-[hsl(var(--status-success-bg))]')}>
                        {b.returned ? 'Закрыта' : BG_REGISTRY_STATUS[b.status]}
                      </span>
                      {!b.returned && b.status === 'received' && !b.fileUploaded && (
                        <div className="typo-descriptor text-[hsl(var(--status-warning))]">нет скана</div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
      )}



      {/* Постгарантия */}
      <div className="space-y-3">
        <h2 className="typo-h2">Постгарантия и допродажи</h2>
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {[
            { label: 'Сдано объектов', value: aftercare.completed },
            { label: 'На гарантии', value: aftercare.underWarranty },
            { label: 'Сделано предложений', value: aftercare.offered },
            { label: 'Продано ТО', value: aftercare.upsellWon },
            { label: 'Обращений всего', value: aftercare.claimsTotal },
            { label: 'Открытых обращений', value: aftercare.claimsOpen },
          ].map((s) => (
            <Card key={s.label} className="shadow-none">
              <CardContent className="p-4 space-y-1">
                <div className="typo-descriptor text-muted-foreground">{s.label}</div>
                <div className="typo-h2 tabular-nums">{s.value}</div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
