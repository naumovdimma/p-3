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
} from '@/types/monthly-project';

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
const VALID_TYPES: DocType[] = ['act', 'invoice', 'warning_letter', 'upload', 'cp', 'engineer_report', 'contract', 'survey_form', 'to_journal', 'photo_fix', 'protocol'];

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
  docs_generated: boolean | number;
  paid: boolean | number;
  paid_at?: string | null;
  is_first: boolean | number;
  survey?: MonthlyCycleSurvey | null;
}

function mapCycle(c: ServerCycle, projectId: string): MonthlyServiceCycle {
  return {
    id: String(c.id),
    monthly_project_id: projectId,
    period_year: Number(c.period_year),
    period_month: Number(c.period_month),
    billing_date: c.billing_date,
    amount: Number(c.amount) || 0,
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
  payment_deadline_days?: number;
  payment_status?: MonthlyProject['payment_status'];
  status?: MonthlyServiceStatus;
  engineer_id?: number | string | null;
  engineer_name?: string | null;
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
    payment_deadline_days: Number(sp.payment_deadline_days) || 10,
    payment_status: sp.payment_status ?? 'unpaid',
    status: normalizeStatus(sp.status),
    engineer_id: sp.engineer_id != null ? String(sp.engineer_id) : undefined,
    engineer_name: sp.engineer_name ?? undefined,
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
  return applyEngineerOverride(mapProjectRaw(sp));
}

// ─── Engineer fallback store ────────────────────────────────────────────
// Пока бэкенд не обновлён (колонки engineer_id / engineer_name), сервер
// возвращает ответ без инженера и перезаписывает локальные данные. Держим
// локальный оверрайд, чтобы выбор не терялся.
const ENGINEER_LS_KEY = 'monthly-engineer-overrides';

function readEngineerOverrides(): Record<string, { id?: string; name?: string }> {
  try {
    const raw = localStorage.getItem(ENGINEER_LS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeEngineerOverride(id: string, value: { id?: string; name?: string }): void {
  try {
    const all = readEngineerOverrides();
    if (!value.id && !value.name) delete all[id];
    else all[id] = value;
    localStorage.setItem(ENGINEER_LS_KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
}

function applyEngineerOverride(p: MonthlyProject): MonthlyProject {
  if (p.engineer_id || p.engineer_name) return p;
  const o = readEngineerOverrides()[p.id];
  if (!o) return p;
  return { ...p, engineer_id: o.id, engineer_name: o.name };
}

// ─── Frontend → Server payloads ─────────────────────────────────────────
function toServerPayload(patch: Partial<MonthlyProject>): Record<string, unknown> {
  const p: Record<string, unknown> = {};
  const passthrough: (keyof MonthlyProject)[] = [
    'title', 'client_name', 'client_inn', 'client_bik', 'client_account',
    'client_email', 'client_phone', 'services', 'is_channel_only',
    'no_channels_provided', 'contract_start_date', 'contract_end_date',
    'billing_day', 'monthly_amount', 'payment_deadline_days',
    'payment_status', 'status', 'force_majeure', 'renewal_notified',
    'engineer_id', 'engineer_name',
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
    if (patch.engineer_id !== undefined || patch.engineer_name !== undefined) {
      writeEngineerOverride(id, { id: patch.engineer_id, name: patch.engineer_name });
    }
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
