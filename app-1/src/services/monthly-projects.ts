// Monthly Services — backend-backed store with an in-memory cache.
// Reads are sync from the cache (which is filled by refresh()); mutations
// are async and update the cache optimistically, then reconcile with the
// server response. UI keeps working via subscribeMonthly() notifications.

import { http, isBackendAvailable } from '@/services/http-client';
import type {
  MonthlyProject,
  MonthlyServiceCycle,
  MonthlyServiceStatus,
  MonthlyCycleSurvey,
  MonthlyPrimarySurvey,
  MonthlyDocument,
  MonthlyAddress,
  MonthlyTariffEntry,
  MonthlyBillingPeriod,
  MonthlyCycleExtra,
} from '@/types/monthly-project';
import { MONTHLY_BILLING_PERIOD_MONTHS } from '@/types/monthly-project';

// ─── Listeners ──────────────────────────────────────────────────────────
type Listener = () => void;
const listeners = new Set<Listener>();
const notify = () => listeners.forEach((l) => l());

export function subscribeMonthly(l: Listener): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

// ─── Cache ──────────────────────────────────────────────────────────────
let cache: MonthlyProject[] = [];
let hasLoaded = false;
let loadingPromise: Promise<MonthlyProject[]> | null = null;

const BACKEND_BASE = (import.meta.env.VITE_API_URL || 'https://backend-lly-crm.ruyou.ru/api').replace(/\/api$/, '');
function resolvePath(url?: string): string | undefined {
  if (!url) return undefined;
  if (/^(https?:|blob:|data:)/.test(url)) return url;
  return `${BACKEND_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

// ─── Server → Frontend mapping ──────────────────────────────────────────
interface ServerDoc {
  id: number | string;
  entity_type?: string;
  entity_id?: number | string;
  category?: string;
  original_name?: string;
  path?: string;
  mime_type?: string;
  size?: number;
  created_at?: string;
}

type DocType = MonthlyDocument['type'];
const VALID_TYPES: DocType[] = [
  'act', 'invoice', 'warning_letter', 'upload', 'cp', 'engineer_report', 'contract',
  'survey_form', 'to_journal', 'photo_fix', 'protocol',
  // Слоты «Начало работ» (первый месяц)
  'ws_photo', 'ws_journal', 'ws_scheme', 'ws_protocol',
  // Подтверждения исполнителя внутри цикла
  'visit_confirm', 'to_confirm',
];

/** Этапы «Настройка каналов» и «Начало производства» объединены в «Начало работ». */
function normalizeStatus(s?: MonthlyServiceStatus): MonthlyServiceStatus {
  if (s === 'setup' || s === 'first_month') return 'work_start';
  return s ?? 'cp';
}

/** Категория может содержать привязку к объекту: `to_journal#<addressId>`. */
function coerceType(cat?: string): DocType {
  const base = (cat ?? '').split('#')[0];
  return (VALID_TYPES.includes(base as DocType) ? base : 'upload') as DocType;
}

function mapDoc(d: ServerDoc, projectId: string, cycleIdsByEntityId: Map<string, string>): MonthlyDocument {
  const isCycle = d.entity_type === 'monthly_cycle';
  const cycleId = isCycle ? cycleIdsByEntityId.get(String(d.entity_id)) : undefined;
  return {
    id: String(d.id),
    monthly_project_id: projectId,
    cycle_id: cycleId,
    type: coerceType(d.category),
    name: d.original_name ?? 'file',
    generated_at: d.created_at ?? new Date().toISOString(),
    file_url: resolvePath(d.path),
    mime_type: d.mime_type,
    size: d.size,
    category: d.category,
  };
}

interface ServerCycle {
  id: number | string;
  monthly_project_id: number | string;
  period_year: number;
  period_month: number;
  billing_date: string;
  amount: number | string;
  period_months?: number | string;
  extras?: MonthlyCycleExtra[] | string | null;
  docs_generated: boolean | number;
  paid: boolean | number;
  paid_at?: string | null;
  is_first: boolean | number;
  survey?: MonthlyCycleSurvey | null;
}

function parseExtras(raw: MonthlyCycleExtra[] | string | null | undefined): MonthlyCycleExtra[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const d = JSON.parse(raw);
    return Array.isArray(d) ? d : [];
  } catch {
    return [];
  }
}

function mapCycle(c: ServerCycle, projectId: string): MonthlyServiceCycle {
  return {
    id: String(c.id),
    monthly_project_id: projectId,
    period_year: Number(c.period_year),
    period_month: Number(c.period_month),
    billing_date: c.billing_date,
    amount: Number(c.amount) || 0,
    period_months: Number(c.period_months) || 1,
    extras: parseExtras(c.extras),
    docs_generated: !!c.docs_generated,
    paid: !!c.paid,
    paid_at: c.paid_at || undefined,
    is_first: !!c.is_first,
    survey: c.survey ?? undefined,
  };
}

interface ServerProject {
  id: number | string;
  request_number: string;
  parent_project_id?: number | string | null;
  object_id?: number | string | null;
  title: string;
  client_name?: string;
  client_inn?: string | null;
  client_bik?: string | null;
  client_account?: string | null;
  client_email?: string | null;
  client_phone?: string | null;
  services?: MonthlyProject['services'] | null;
  is_channel_only?: boolean | number;
  no_channels_provided?: boolean | number;
  contract_start_date?: string | null;
  contract_end_date?: string | null;
  billing_day?: number;
  monthly_amount?: number | string;
  billing_period?: MonthlyBillingPeriod;
  tariff_history?: MonthlyTariffEntry[] | string | null;
  payment_deadline_days?: number;
  payment_status?: MonthlyProject['payment_status'];
  status?: MonthlyServiceStatus;
  engineer_id?: number | string | null;
  engineer_name?: string | null;
  lifecycle_state?: MonthlyProject['lifecycle_state'];
  suspended_at?: string | null;
  suspend_reason?: string | null;
  terminated_at?: string | null;
  termination_date?: string | null;
  termination_reason?: string | null;
  force_majeure?: boolean | number;
  renewal_notified?: boolean | number;
  primary_survey?: MonthlyPrimarySurvey | null;
  questionnaire_data?: MonthlyProject['questionnaire_data'];
  sites?: MonthlyProject['sites'];
  cp?: MonthlyProject['cp'];
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
  addresses?: Array<{ id: number | string; address: string; object_type?: string | null }>;
  cycles?: ServerCycle[];
  documents?: ServerDoc[];
}

function parseTariffHistory(raw: MonthlyTariffEntry[] | string | null | undefined): MonthlyTariffEntry[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const d = JSON.parse(raw);
    return Array.isArray(d) ? d : [];
  } catch {
    return [];
  }
}

function mapProjectRaw(sp: ServerProject): MonthlyProject {
  const projectId = String(sp.id);
  const cycles = (sp.cycles ?? []).map((c) => mapCycle(c, projectId));
  // Build map from server cycle-id → frontend cycle-id (both are stringified numeric IDs).
  const cycleIdMap = new Map<string, string>();
  (sp.cycles ?? []).forEach((c) => {
    cycleIdMap.set(String(c.id), String(c.id));
  });
  const documents = (sp.documents ?? []).map((d) => mapDoc(d, projectId, cycleIdMap));
  const addresses: MonthlyAddress[] = (sp.addresses ?? []).map((a) => ({
    id: String(a.id),
    address: a.address,
    object_type: a.object_type ?? undefined,
    object_id: (a as { object_id?: string | number }).object_id != null
      ? String((a as { object_id?: string | number }).object_id)
      : undefined,
  }));

  return {
    id: projectId,
    request_number: sp.request_number ?? '',
    parent_project_id: sp.parent_project_id ? String(sp.parent_project_id) : undefined,
    object_id: sp.object_id != null ? String(sp.object_id) : undefined,
    title: sp.title ?? 'Ежемесячные услуги',
    client_name: sp.client_name ?? '',
    client_inn: sp.client_inn ?? undefined,
    client_bik: sp.client_bik ?? undefined,
    client_account: sp.client_account ?? undefined,
    client_email: sp.client_email ?? undefined,
    client_phone: sp.client_phone ?? undefined,
    addresses,
    services: sp.services ?? { apu: false, rspi: false, fire: false, channels: false },
    is_channel_only: !!sp.is_channel_only,
    no_channels_provided: !!sp.no_channels_provided,
    contract_start_date: sp.contract_start_date ?? '',
    contract_end_date: sp.contract_end_date ?? '',
    billing_day: Number(sp.billing_day) || 30,
    monthly_amount: Number(sp.monthly_amount) || 0,
    billing_period: sp.billing_period ?? 'month',
    tariff_history: parseTariffHistory(sp.tariff_history),
    payment_deadline_days: Number(sp.payment_deadline_days) || 10,
    payment_status: sp.payment_status ?? 'unpaid',
    status: normalizeStatus(sp.status),
    engineer_id: sp.engineer_id != null ? String(sp.engineer_id) : undefined,
    engineer_name: sp.engineer_name ?? undefined,
    lifecycle_state: sp.lifecycle_state ?? 'active',
    suspended_at: sp.suspended_at ?? undefined,
    suspend_reason: sp.suspend_reason ?? undefined,
    terminated_at: sp.terminated_at ?? undefined,
    termination_date: sp.termination_date ?? undefined,
    termination_reason: sp.termination_reason ?? undefined,
    force_majeure: !!sp.force_majeure,
    renewal_notified: !!sp.renewal_notified,
    primary_survey: sp.primary_survey ?? undefined,
    cycles,
    documents,
    created_at: sp.created_at ?? new Date().toISOString(),
    updated_at: sp.updated_at ?? new Date().toISOString(),
    notes: sp.notes ?? undefined,
    questionnaire_data: sp.questionnaire_data ?? undefined,
    sites: sp.sites ?? undefined,
    cp: sp.cp ?? undefined,
  };
}


function mapProject(sp: ServerProject): MonthlyProject {
  const p = mapProjectRaw(sp);
  // Пока миграция lifecycle не применена, бэкенд не возвращает эти поля —
  // подмешиваем локально сохранённое состояние, чтобы приостановка работала.
  if (sp.lifecycle_state == null) {
    const overlay = readLifecycleOverlay()[p.id];
    if (overlay) return { ...p, ...overlay };
  }
  return p;
}

// ─── Локальный оверлей состояния договора (фолбэк до миграции) ───────────
type LifecyclePatch = Pick<
  MonthlyProject,
  'lifecycle_state' | 'suspended_at' | 'suspend_reason'
  | 'terminated_at' | 'termination_date' | 'termination_reason'
>;

const LIFECYCLE_LS = 'monthly-lifecycle-fallback';

function readLifecycleOverlay(): Record<string, Partial<LifecyclePatch>> {
  try {
    return JSON.parse(localStorage.getItem(LIFECYCLE_LS) || '{}') as Record<string, Partial<LifecyclePatch>>;
  } catch {
    return {};
  }
}

function writeLifecycleOverlay(id: string, patch: Partial<LifecyclePatch> | null): void {
  try {
    const all = readLifecycleOverlay();
    if (patch === null) delete all[id];
    else all[id] = patch;
    localStorage.setItem(LIFECYCLE_LS, JSON.stringify(all));
  } catch {
    /* storage unavailable */
  }
}

/** Применяет состояние договора: сначала локально, затем на сервер (если поля есть). */
async function applyLifecycle(id: string, patch: Partial<LifecyclePatch> & Partial<MonthlyProject>): Promise<void> {
  const { lifecycle_state, suspended_at, suspend_reason, terminated_at, termination_date, termination_reason } = patch;
  writeLifecycleOverlay(
    id,
    lifecycle_state === 'active'
      ? { lifecycle_state: 'active' }
      : { lifecycle_state, suspended_at, suspend_reason, terminated_at, termination_date, termination_reason },
  );
  const existing = cache.find((p) => p.id === id);
  if (existing) {
    upsert({ ...existing, ...patch });
    notify();
  }
  try {
    await monthlyApi.update(id, patch);
  } catch (e) {
    console.warn('[monthly] lifecycle update not persisted on server (миграция не применена?)', e);
  }
}

// ─── Журнал событий (переиспользуем project_timeline со смещением id) ────
/** Смещение id, чтобы ТО-договоры не пересекались с обычными проектами. */
export const MONTHLY_ID_OFFSET = 9_000_000;

export const monthlyTimelineId = (id: string) => MONTHLY_ID_OFFSET + Number(id);

export interface MonthlyEvent {
  id: string;
  action: string;
  user_name: string;
  timestamp: string;
  from_column?: string;
  to_column?: string;
}

/** Локальный фолбэк журнала: используется, если backend-таймлайн недоступен. */
const MONTHLY_EVENTS_LS = 'monthly-events-fallback';

function readLocalEvents(): Record<string, MonthlyEvent[]> {
  try {
    return JSON.parse(localStorage.getItem(MONTHLY_EVENTS_LS) || '{}') as Record<string, MonthlyEvent[]>;
  } catch {
    return {};
  }
}

function writeLocalEvent(projectId: string, e: MonthlyEvent): void {
  try {
    const all = readLocalEvents();
    all[projectId] = [e, ...(all[projectId] ?? [])].slice(0, 200);
    localStorage.setItem(MONTHLY_EVENTS_LS, JSON.stringify(all));
  } catch {
    /* storage unavailable — журнал просто не сохранится локально */
  }
}

/** Пишет событие в историю договора ТО. Ошибки не мешают основному действию. */
export async function logMonthlyEvent(
  projectId: string,
  action: string,
  userName?: string,
  columns?: { from?: string; to?: string },
): Promise<void> {
  const local: MonthlyEvent = {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    action,
    user_name: userName || 'Система',
    timestamp: new Date().toISOString(),
    from_column: columns?.from,
    to_column: columns?.to,
  };
  try {
    await http.post('/project-timeline', {
      project_id: monthlyTimelineId(projectId),
      action,
      user_name: userName || 'Система',
      from_column: columns?.from,
      to_column: columns?.to,
    });
  } catch (e) {
    console.warn('[monthly] timeline log failed, using local fallback', e);
    writeLocalEvent(projectId, local);
  }
}

/** История событий договора ТО (новые сверху). */
export async function getMonthlyEvents(projectId: string): Promise<MonthlyEvent[]> {
  const local = readLocalEvents()[projectId] ?? [];
  let server: MonthlyEvent[] = [];
  try {
    const rows = await http.get<Array<Record<string, unknown>>>('/project-timeline', {
      project_id: monthlyTimelineId(projectId),
    });
    server = rows.map((t) => ({
      id: String(t.id),
      action: String(t.action ?? ''),
      user_name: String(t.user_name ?? ''),
      timestamp: String(t.created_at ?? t.timestamp ?? ''),
      from_column: (t.from_column as string) ?? undefined,
      to_column: (t.to_column as string) ?? undefined,
    }));
  } catch (e) {
    console.warn('[monthly] timeline load failed', e);
  }
  return [...server, ...local].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

// ─── Frontend → Server payloads ─────────────────────────────────────────
function toServerPayload(patch: Partial<MonthlyProject>): Record<string, unknown> {
  const p: Record<string, unknown> = {};
  const passthrough: (keyof MonthlyProject)[] = [
    'title', 'client_name', 'client_inn', 'client_bik', 'client_account',
    'client_email', 'client_phone', 'services', 'is_channel_only',
    'no_channels_provided', 'contract_start_date', 'contract_end_date',
    'billing_day', 'monthly_amount', 'billing_period', 'tariff_history',
    'payment_deadline_days',
    'payment_status', 'status', 'force_majeure', 'renewal_notified',
    'engineer_id', 'engineer_name',
    'lifecycle_state', 'suspended_at', 'suspend_reason',
    'terminated_at', 'termination_date', 'termination_reason',
    'primary_survey', 'questionnaire_data', 'sites', 'cp', 'notes',
    'request_number',
  ];
  for (const k of passthrough) {
    if (patch[k] !== undefined) p[k] = patch[k];
  }
  if (patch.object_id !== undefined) {
    p.object_id = patch.object_id ? Number(patch.object_id) : null;
  }
  if (patch.parent_project_id !== undefined) {
    p.parent_project_id = patch.parent_project_id ? Number(patch.parent_project_id) : null;
  }
  if (patch.addresses !== undefined) {
    p.addresses = patch.addresses.map((a) => ({
      address: a.address,
      object_type: a.object_type ?? null,
      object_id: a.object_id ? Number(a.object_id) : null,
    }));
  }
  return p;
}

// ─── Cache helpers ──────────────────────────────────────────────────────
function upsert(p: MonthlyProject): void {
  const i = cache.findIndex((x) => x.id === p.id);
  if (i >= 0) cache = [...cache.slice(0, i), p, ...cache.slice(i + 1)];
  else cache = [p, ...cache];
}

function removeFromCache(id: string): void {
  cache = cache.filter((x) => x.id !== id);
}

// ─── Public helpers (pure) ──────────────────────────────────────────────
export function getCurrentCycle(p: MonthlyProject, now: Date = new Date()): MonthlyServiceCycle | undefined {
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  return p.cycles.find((c) => c.period_year === y && c.period_month === m);
}

export function isCurrentCycleDone(p: MonthlyProject, now: Date = new Date()): boolean {
  const c = getCurrentCycle(p, now);
  if (!c) return false;
  if (!c.paid || !c.docs_generated) return false;
  if (!p.is_channel_only && !c.survey?.submitted_at) return false;
  return true;
}

export function getNextBillingDate(p: MonthlyProject, now: Date = new Date()): Date {
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const dimCur = new Date(y, m, 0).getDate();
  const bdCur = Math.min(p.billing_day || 30, dimCur);
  const hasCurrent = !!getCurrentCycle(p, now);
  if (!hasCurrent && now.getDate() < bdCur) {
    return new Date(y, m - 1, bdCur);
  }
  const nm = m === 12 ? 1 : m + 1;
  const ny = m === 12 ? y + 1 : y;
  const dimNext = new Date(ny, nm, 0).getDate();
  return new Date(ny, nm - 1, Math.min(p.billing_day || 30, dimNext));
}


// ─── Тариф и периодичность (Очередь B) ──────────────────────────────────
const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** Тариф, действовавший на указанную дату. Без истории — текущий monthly_amount. */
export function getTariffAt(p: MonthlyProject, date: string | Date = new Date()): number {
  const day = typeof date === 'string' ? date.slice(0, 10) : ymd(date);
  const history = (p.tariff_history ?? []).filter((t) => t.effective_from);
  if (history.length === 0) return p.monthly_amount || 0;
  const sorted = [...history].sort((a, b) => a.effective_from.localeCompare(b.effective_from));
  const applicable = sorted.filter((t) => t.effective_from <= day);
  const chosen = applicable.length > 0 ? applicable[applicable.length - 1] : sorted[0];
  return Number(chosen.amount) || 0;
}

/** Действующий сейчас тариф + дата, с которой он применяется. */
export function getCurrentTariff(p: MonthlyProject): { amount: number; since?: string } {
  const history = [...(p.tariff_history ?? [])]
    .filter((t) => t.effective_from)
    .sort((a, b) => a.effective_from.localeCompare(b.effective_from));
  const today = ymd(new Date());
  const applicable = history.filter((t) => t.effective_from <= today);
  const current = applicable[applicable.length - 1];
  if (current) return { amount: Number(current.amount) || 0, since: current.effective_from };
  return { amount: p.monthly_amount || 0, since: p.contract_start_date || undefined };
}

/** Число месяцев в одном цикле выставления. */
export function getPeriodMonths(p: MonthlyProject): number {
  return MONTHLY_BILLING_PERIOD_MONTHS[p.billing_period ?? 'month'] ?? 1;
}

/** Сумма доп. работ цикла (только позиции, включённые в УПД). */
export function getExtrasTotal(c?: MonthlyServiceCycle, onlyUpd = true): number {
  return (c?.extras ?? [])
    .filter((e) => (onlyUpd ? e.in_upd : true))
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
}

/** Итог к оплате за цикл: абонплата + доп. работы в УПД. */
export function getCycleTotal(c?: MonthlyServiceCycle): number {
  if (!c) return 0;
  return (Number(c.amount) || 0) + getExtrasTotal(c);
}

// ─── HTTP wrapper helpers ───────────────────────────────────────────────
function unwrapList<T>(resp: unknown): T[] {
  if (Array.isArray(resp)) return resp as T[];
  const r = resp as { items?: T[] } | null | undefined;
  return r?.items ?? [];
}

// ─── Loading / refresh ──────────────────────────────────────────────────
async function fetchAll(): Promise<MonthlyProject[]> {
  if (!(await isBackendAvailable())) return [];
  const resp = await http.get<unknown>('/monthly-project', { expand: 'addresses,cycles,documents' });
  const list = unwrapList<ServerProject>(resp);
  return list.map(mapProject);
}

async function fetchOne(id: string): Promise<MonthlyProject | undefined> {
  if (!(await isBackendAvailable())) return undefined;
  try {
    const sp = await http.get<ServerProject>(`/monthly-project/${id}`, { expand: 'addresses,cycles,documents' });
    return mapProject(sp);
  } catch {
    return undefined;
  }
}

/** Force refresh cache from the server. Notifies listeners. */
export async function refreshMonthly(): Promise<MonthlyProject[]> {
  if (loadingPromise) return loadingPromise;
  loadingPromise = fetchAll()
    .then((list) => {
      cache = list;
      hasLoaded = true;
      notify();
      return cache;
    })
    .catch((e) => {
      console.warn('[monthly] refresh failed', e);
      return cache;
    })
    .finally(() => {
      loadingPromise = null;
    });
  return loadingPromise;
}

async function refreshOne(id: string): Promise<void> {
  const p = await fetchOne(id);
  if (p) {
    upsert(p);
    notify();
  }
}

/** Следующий свободный номер заявки ТО по локальному кэшу (ТО-YYYY-NNNN). */
function nextRequestNumber(): string {
  const prefix = `ТО-${new Date().getFullYear()}-`;
  const used = new Set(cache.map((p) => p.request_number));
  let max = 0;
  for (const n of used) {
    if (!n?.startsWith(prefix)) continue;
    const suffix = parseInt(n.slice(prefix.length), 10);
    if (Number.isFinite(suffix) && suffix > max) max = suffix;
  }
  let candidate: string;
  do {
    max += 1;
    candidate = prefix + String(max).padStart(4, '0');
  } while (used.has(candidate));
  return candidate;
}

// ─── Public API ─────────────────────────────────────────────────────────
export const monthlyApi = {
  /** Sync — returns whatever's in cache. Triggers a background refresh on first call. */
  list(): MonthlyProject[] {
    if (!hasLoaded && !loadingPromise) {
      void refreshMonthly();
    }
    return cache;
  },

  get(id: string): MonthlyProject | undefined {
    return cache.find((p) => p.id === id);
  },

  refresh: refreshMonthly,

  /** Приостановить обслуживание (за неоплату или по заявлению заказчика). */
  async suspend(id: string, reason: string, userName?: string): Promise<void> {
    await applyLifecycle(id, {
      lifecycle_state: 'suspended',
      suspended_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
      suspend_reason: reason,
    });
    await logMonthlyEvent(id, `Обслуживание приостановлено: ${reason}`, userName);
  },

  /** Возобновить обслуживание после приостановки. */
  async resume(id: string, userName?: string): Promise<void> {
    await applyLifecycle(id, {
      lifecycle_state: 'active',
      suspended_at: undefined,
      suspend_reason: undefined,
    });
    await logMonthlyEvent(id, 'Обслуживание возобновлено', userName);
  },

  /** Досрочное расторжение договора ТО. */
  async terminate(id: string, reason: string, date: string, userName?: string): Promise<void> {
    await applyLifecycle(id, {
      lifecycle_state: 'terminated',
      terminated_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
      termination_date: date,
      termination_reason: reason,
      status: 'completed',
    });
    await logMonthlyEvent(id, `Договор расторгнут (${date}): ${reason}`, userName);
  },


  /** Запись в журнал событий договора ТО. */
  log: logMonthlyEvent,


  async create(input: Partial<MonthlyProject>): Promise<MonthlyProject> {
    const payload = toServerPayload({ status: 'cp', ...input });
    let sp: ServerProject;
    try {
      sp = await http.post<ServerProject>('/monthly-project', payload);
    } catch (e) {
      // Бэкенд может упасть на автогенерации номера (коллизия после удалений) —
      // повторяем с явным номером, посчитанным по локальному списку.
      if (payload.request_number) throw e;
      console.warn('[monthly] create failed, retrying with explicit request_number', e);
      sp = await http.post<ServerProject>('/monthly-project', {
        ...payload,
        request_number: nextRequestNumber(),
      });
    }
    const p = mapProject(sp);
    upsert(p);
    notify();
    return p;
  },

  async update(id: string, patch: Partial<MonthlyProject>): Promise<MonthlyProject | undefined> {
    // Optimistic local update for most fields (except cycles/documents, which
    // are managed by dedicated endpoints).
    const existing = cache.find((p) => p.id === id);
    if (existing) {
      const { cycles: _c, documents: _d, ...rest } = patch;
      if (Object.keys(rest).length > 0) {
        upsert({ ...existing, ...(rest as Partial<MonthlyProject>) });
        notify();
      }
    }
    try {
      const sp = await http.put<ServerProject>(`/monthly-project/${id}`, toServerPayload(patch));
      const p = mapProject(sp);
      upsert(p);
      notify();
      return p;
    } catch (e) {
      console.warn('[monthly] update failed', e);
      void refreshOne(id);
      throw e;
    }
  },

  async remove(id: string): Promise<void> {
    removeFromCache(id);
    notify();
    try {
      await http.delete(`/monthly-project/${id}`);
    } catch (e) {
      console.warn('[monthly] delete failed', e);
      void refreshMonthly();
    }
  },

  async signContract(id: string): Promise<void> {
    await http.post<ServerProject>(`/monthly-project/${id}/sign-contract`).then((sp) => {
      upsert(mapProject(sp));
      notify();
    });
  },

  async finishSetup(id: string): Promise<void> {
    const sp = await http.post<ServerProject>(`/monthly-project/${id}/finish-setup`);
    upsert(mapProject(sp));
    notify();
  },

  async toggleForceMajeure(id: string): Promise<void> {
    const sp = await http.post<ServerProject>(`/monthly-project/${id}/toggle-force-majeure`);
    upsert(mapProject(sp));
    notify();
  },

  async renew(id: string): Promise<MonthlyProject | undefined> {
    const sp = await http.post<ServerProject>(`/monthly-project/${id}/renew`);
    const p = mapProject(sp);
    upsert(p);
    notify();
    return p;
  },

  async createCycleNow(id: string): Promise<MonthlyServiceCycle | undefined> {
    try {
      const sp = await http.post<ServerProject>(`/monthly-project/${id}/create-cycle-now`);
      const p = mapProject(sp);
      upsert(p);
      notify();
      return p.cycles[p.cycles.length - 1];
    } catch {
      return undefined;
    }
  },

  async savePrimarySurvey(id: string, survey: MonthlyPrimarySurvey): Promise<void> {
    await this.update(id, { primary_survey: { ...survey, filled_at: new Date().toISOString() } });
  },

  async saveCycleSurvey(projectId: string, cycleId: string, survey: MonthlyCycleSurvey): Promise<void> {
    await http.post(`/monthly-service-cycle/${cycleId}/save-survey`, { survey });
    await refreshOne(projectId);
  },

  /**
   * Патч данных цикла (статусы объектов, АВР, служебные метки) без выставления
   * `submitted_at` — в отличие от saveCycleSurvey, которая означает «ТО сдано».
   */
  async patchCycleSurvey(
    projectId: string,
    cycleId: string,
    patch: Partial<MonthlyCycleSurvey>,
  ): Promise<void> {
    const project = cache.find((p) => p.id === projectId);
    const cycle = project?.cycles.find((c) => c.id === cycleId);
    const base: MonthlyCycleSurvey = cycle?.survey ?? {
      investigation_done: false,
      journal_photographed: false,
      photos: [],
      journal_photos: [],
    };
    const survey = { ...base, ...patch };
    if (project && cycle) {
      // optimistic
      upsert({
        ...project,
        cycles: project.cycles.map((c) => (c.id === cycleId ? { ...c, survey } : c)),
      });
      notify();
    }
    try {
      await http.put(`/monthly-service-cycle/${cycleId}`, { survey });
    } catch (e) {
      console.warn('[monthly] patchCycleSurvey failed', e);
    }
    await refreshOne(projectId);
  },


  /** Изменение тарифа с датой вступления в силу — пишет историю и лог событий. */
  async changeTariff(
    id: string,
    entry: { amount: number; effective_from: string; reason?: MonthlyTariffEntry['reason']; comment?: string },
    userName?: string,
  ): Promise<void> {
    const p = cache.find((x) => x.id === id);
    if (!p) return;
    const history: MonthlyTariffEntry[] = [...(p.tariff_history ?? [])];
    // Первая запись фиксирует изначальный тариф, чтобы прошлые циклы не переоценились.
    if (history.length === 0 && (p.monthly_amount || 0) > 0) {
      history.push({
        id: `t-${Date.now()}-0`,
        amount: p.monthly_amount,
        effective_from: (p.contract_start_date || p.created_at || '').slice(0, 10) || entry.effective_from,
        reason: 'other',
        comment: 'Изначальный тариф по договору',
        created_at: new Date().toISOString(),
      });
    }
    history.push({
      id: `t-${Date.now()}`,
      amount: Number(entry.amount) || 0,
      effective_from: entry.effective_from,
      reason: entry.reason,
      comment: entry.comment,
      author: userName,
      created_at: new Date().toISOString(),
    });
    history.sort((a, b) => a.effective_from.localeCompare(b.effective_from));
    // monthly_amount держим равным последнему действующему тарифу.
    const today = new Date().toISOString().slice(0, 10);
    const active = history.filter((t) => t.effective_from <= today);
    const current = active[active.length - 1] ?? history[0];
    await this.update(id, { tariff_history: history, monthly_amount: current.amount });
    await logMonthlyEvent(
      id,
      `Тариф изменён на ${new Intl.NumberFormat('ru-RU').format(entry.amount)} ₽/мес с ${entry.effective_from}`
        + (entry.comment ? ` — ${entry.comment}` : ''),
      userName,
    );
  },

  /** Периодичность выставления счетов. */
  async setBillingPeriod(id: string, period: MonthlyBillingPeriod, userName?: string): Promise<void> {
    await this.update(id, { billing_period: period });
    await logMonthlyEvent(id, 'Периодичность выставления: месяц', userName);
  },

  /** Добавить доп. работу в цикл. */
  async addCycleExtra(
    projectId: string,
    cycleId: string,
    extra: { description: string; amount: number; in_upd?: boolean },
    userName?: string,
  ): Promise<void> {
    const p = cache.find((x) => x.id === projectId);
    const cycle = p?.cycles.find((c) => c.id === cycleId);
    if (!p || !cycle) return;
    const row: MonthlyCycleExtra = {
      id: `e-${Date.now()}`,
      description: extra.description,
      amount: Number(extra.amount) || 0,
      in_upd: extra.in_upd !== false,
      created_at: new Date().toISOString(),
      author: userName,
    };
    await this.saveCycleExtras(projectId, cycleId, [...(cycle.extras ?? []), row]);
    await logMonthlyEvent(
      projectId,
      `Добавлены доп. работы за период ${cycle.period_month}.${cycle.period_year}: ${row.description} — ${new Intl.NumberFormat('ru-RU').format(row.amount)} ₽`,
      userName,
    );
  },

  /** Удалить доп. работу из цикла. */
  async removeCycleExtra(projectId: string, cycleId: string, extraId: string, userName?: string): Promise<void> {
    const p = cache.find((x) => x.id === projectId);
    const cycle = p?.cycles.find((c) => c.id === cycleId);
    if (!p || !cycle) return;
    const removed = (cycle.extras ?? []).find((e) => e.id === extraId);
    await this.saveCycleExtras(projectId, cycleId, (cycle.extras ?? []).filter((e) => e.id !== extraId));
    if (removed) {
      await logMonthlyEvent(projectId, `Удалены доп. работы: ${removed.description}`, userName);
    }
  },

  /** Сохранить список доп. работ цикла (optimistic + PUT). */
  async saveCycleExtras(projectId: string, cycleId: string, extras: MonthlyCycleExtra[]): Promise<void> {
    const p = cache.find((x) => x.id === projectId);
    if (p) {
      upsert({ ...p, cycles: p.cycles.map((c) => (c.id === cycleId ? { ...c, extras } : c)) });
      notify();
    }
    try {
      await http.put(`/monthly-service-cycle/${cycleId}`, { extras });
    } catch (e) {
      console.warn('[monthly] saveCycleExtras failed', e);
    }
    await refreshOne(projectId);
  },

  async markPaid(projectId: string, cycleId: string): Promise<void> {
    await http.post(`/monthly-service-cycle/${cycleId}/mark-paid`);
    await refreshOne(projectId);
  },

  async unmarkPaid(projectId: string, cycleId: string): Promise<void> {
    await http.post(`/monthly-service-cycle/${cycleId}/unmark-paid`);
    await refreshOne(projectId);
  },

  async generateDocs(projectId: string, cycleId: string): Promise<void> {
    await http.post(`/monthly-service-cycle/${cycleId}/generate-docs`);
    await refreshOne(projectId);
  },

  /** Bulk-set cycle flags after file changes (used to sync docs_generated on upload/remove). */
  async setCycleFlags(
    projectId: string,
    cycleId: string,
    flags: { docs_generated?: boolean; survey_submitted?: boolean | 'clear' },
  ): Promise<void> {
    if (flags.docs_generated !== undefined) {
      // We express "docs_generated=true" via generate-docs; there's no untoggle endpoint
      // on the server yet, so we PATCH the cycle directly.
      try {
        await http.put(`/monthly-service-cycle/${cycleId}`, { docs_generated: flags.docs_generated });
      } catch (e) {
        console.warn('[monthly] setCycleFlags failed', e);
      }
    }
    if (flags.survey_submitted !== undefined) {
      if (flags.survey_submitted === 'clear') {
        try {
          await http.put(`/monthly-service-cycle/${cycleId}`, { survey: null });
        } catch (e) {
          console.warn('[monthly] survey clear failed', e);
        }
      } else if (flags.survey_submitted === true) {
        await this.saveCycleSurvey(projectId, cycleId, {
          investigation_done: true,
          journal_photographed: true,
          photos: [],
          journal_photos: [],
        });
      }
    }
    await refreshOne(projectId);
  },

  // Deprecated on the client — scheduler runs on the server via cron.
  tick(): { createdCycles: number; overdueMarked: number } {
    return { createdCycles: 0, overdueMarked: 0 };
  },

  setColumn(id: string, status: MonthlyServiceStatus): void {
    void this.update(id, { status });
  },
};

// ─── File attachments ───────────────────────────────────────────────────
export const monthlyFilesApi = {
  /**
   * Upload a file scoped to a monthly project or one of its cycles.
   * category is stored in File.category and drives frontend classification
   * (act / invoice / engineer_report / upload / contract / cp).
   */
  async upload(
    monthlyProjectId: string,
    cycleId: string | null,
    category: string,
    file: File,
  ): Promise<void> {
    if (!(await isBackendAvailable())) {
      throw new Error('Бэкенд недоступен — файл не загружен');
    }
    const fd = new FormData();
    fd.append('file', file);
    if (cycleId) {
      fd.append('entity_type', 'monthly_cycle');
      fd.append('entity_id', cycleId);
    } else {
      fd.append('entity_type', 'monthly_project');
      fd.append('entity_id', monthlyProjectId);
    }
    fd.append('category', category);
    await http.upload('/file', fd);
    await refreshOne(monthlyProjectId);
  },

  async remove(monthlyProjectId: string, fileId: string): Promise<void> {
    if (!(await isBackendAvailable())) return;
    try {
      await http.delete(`/file/${fileId}`);
    } catch (e) {
      console.warn('[monthly] file delete failed', e);
    }
    await refreshOne(monthlyProjectId);
  },
};

// Kick off the initial load in the background so the first render has data
// ready when the user opens /monthly.
if (typeof window !== 'undefined') {
  setTimeout(() => { void refreshMonthly(); }, 0);
  // Refresh on tab focus so long-open sessions catch server-side cron changes.
  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void refreshMonthly();
  });
  window.addEventListener('focus', () => { void refreshMonthly(); });
}
