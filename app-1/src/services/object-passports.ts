// Паспорта объектов — backend-backed store (Yii2 REST /object-passport)
// с in-memory кэшом и подпиской для UI.

import { http, isBackendAvailable } from '@/services/http-client';
import { filesApi } from '@/services/api';
import { resolveBackendAssetUrl } from '@/services/asset-url';
import type {
  ObjectPassport,
  ObjectPassportStatus,
  ObjectAttachment,
  ObjectAttachmentCategory,
  ObjectEquipmentItem,
} from '@/types/object-passport';

import { emptyNetworkDetails } from '@/types/object-passport';

// ─── Listeners ──────────────────────────────────────────────────────────
type Listener = () => void;
const listeners = new Set<Listener>();
const notify = () => listeners.forEach((l) => l());

export function subscribeObjects(l: Listener): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

// ─── Cache ──────────────────────────────────────────────────────────────
let cache: ObjectPassport[] = [];
let hasLoaded = false;
let loadingPromise: Promise<ObjectPassport[]> | null = null;
let lastRefreshError: unknown = null;

export function resolveObjectFileUrl(url?: string): string | undefined {
  return resolveBackendAssetUrl(url);
}

// ─── Mapping ────────────────────────────────────────────────────────────
function parseJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return (parsed ?? fallback) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
}

function mapObject(raw: any): ObjectPassport {
  const network = parseJson(raw.network_details, emptyNetworkDetails());
  return {
    id: String(raw.id),
    address: raw.address || '',
    object_code: raw.object_code || undefined,
    client_id: raw.client_id ? String(raw.client_id) : undefined,
    client_name: raw.client_name || undefined,
    client_inn: raw.client_inn || undefined,
    responsible_engineer_id: raw.responsible_engineer_id ? String(raw.responsible_engineer_id) : undefined,
    responsible_engineer: raw.responsibleEngineer ? { id: String(raw.responsibleEngineer.id), name: raw.responsibleEngineer.name, role: raw.responsibleEngineer.role } : undefined,
    maintenance_periodicity: raw.maintenance_periodicity || undefined,
    next_maintenance_date: raw.next_maintenance_date || undefined,
    status: (raw.status || 'lead_inspection') as ObjectPassportStatus,
    verification_status: (raw.verification_status || 'ai_created') as ObjectPassport['verification_status'],
    verification_source: raw.verification_source || undefined,
    verified_by_employee_id: raw.verified_by_employee_id ? String(raw.verified_by_employee_id) : undefined,
    verified_at: raw.verified_at || undefined,
    verification_note: raw.verification_note || undefined,
    contacts_on_site: parseJson(raw.contacts_on_site, [] as ObjectPassport['contacts_on_site']),
    access_rules: raw.access_rules || undefined,
    tu_number: raw.tu_number || undefined,
    tu_issued_date: raw.tu_issued_date || undefined,
    tu_expiry_date: raw.tu_expiry_date || undefined,
    system_112_status: (raw.system_112_status || 'not_started') as ObjectPassport['system_112_status'],
    network_details: {
      ...emptyNetworkDetails(),
      ...network,
      ip_addresses: Array.isArray(network?.ip_addresses) ? network.ip_addresses : [],
      sim_numbers: Array.isArray(network?.sim_numbers) ? network.sim_numbers : [],
    },
    equipment_list: parseJson(raw.equipment_list, [] as ObjectPassport['equipment_list']),
    attachments: parseJson(raw.attachments, [] as ObjectAttachment[]),
    notes: raw.notes || undefined,
    created_at: raw.created_at || undefined,
    updated_at: raw.updated_at || undefined,
  };
}

function toPayload(patch: Partial<ObjectPassport>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const copy = ['address', 'object_code', 'client_name', 'client_inn', 'status', 'access_rules',
    'tu_number', 'tu_issued_date', 'tu_expiry_date', 'system_112_status', 'notes',
    'verification_status', 'verification_source', 'verification_note'] as const;
  copy.forEach((k) => { if (patch[k] !== undefined) out[k] = patch[k] ?? null; });
  if (patch.client_id !== undefined) out.client_id = patch.client_id ? Number(patch.client_id) : null;
  if (patch.responsible_engineer_id !== undefined) out.responsible_engineer_id = patch.responsible_engineer_id ? Number(patch.responsible_engineer_id) : null;
  if (patch.maintenance_periodicity !== undefined) out.maintenance_periodicity = patch.maintenance_periodicity || null;
  if (patch.next_maintenance_date !== undefined) out.next_maintenance_date = patch.next_maintenance_date || null;
  if (patch.verified_by_employee_id !== undefined) out.verified_by_employee_id = patch.verified_by_employee_id ? Number(patch.verified_by_employee_id) : null;
  if (patch.verified_at !== undefined) out.verified_at = patch.verified_at || null;
  if (patch.contacts_on_site !== undefined) out.contacts_on_site = patch.contacts_on_site;
  if (patch.network_details !== undefined) out.network_details = patch.network_details;
  if (patch.equipment_list !== undefined) out.equipment_list = patch.equipment_list;
  if (patch.attachments !== undefined) out.attachments = patch.attachments;
  return out;
}

function unwrapList<T>(resp: unknown): T[] {
  if (Array.isArray(resp)) return resp as T[];
  const r = resp as { items?: T[] } | null | undefined;
  return r?.items ?? [];
}

function upsert(obj: ObjectPassport) {
  const idx = cache.findIndex((o) => o.id === obj.id);
  if (idx >= 0) cache[idx] = obj;
  else cache = [obj, ...cache];
}

// ─── Локальный fallback ─────────────────────────────────────────────────
// Эндпоинт /object-passport появится только после деплоя бэкенда (миграция +
// контроллер уже в репозитории). До этого паспорта хранятся локально, чтобы
// раздел «Объекты» был работоспособен.
const LOCAL_KEY = 'p3_object_passports';
let endpointMissing = false;

function isMissingEndpoint(e: unknown): boolean {
  return /API 404|404/.test(String((e as Error)?.message ?? ''));
}

function loadLocal(): ObjectPassport[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(mapObject) : [];
  } catch {
    return [];
  }
}

function saveLocal() {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(cache));
  } catch { /* noop */ }
}

// ─── Loading ────────────────────────────────────────────────────────────
async function fetchAll(): Promise<ObjectPassport[]> {
  if (endpointMissing) return loadLocal();
  if (!(await isBackendAvailable())) throw new Error('Backend unavailable while loading object passports');
  try {
    // The backend keeps the engineer id on the passport and exposes the
    // readable employee object only through the explicit REST expansion.
    const resp = await http.get<unknown>('/object-passport', { expand: 'responsibleEngineer' });
    return unwrapList<any>(resp).map(mapObject);
  } catch (e) {
    if (isMissingEndpoint(e)) {
      endpointMissing = true;
      return loadLocal();
    }
    throw e;
  }
}

export async function refreshObjects(): Promise<ObjectPassport[]> {
  if (loadingPromise) return loadingPromise;
  loadingPromise = fetchAll()
    .then((list) => {
      lastRefreshError = null;
      cache = list;
      hasLoaded = true;
      notify();
      return cache;
    })
    .catch((e) => {
      lastRefreshError = e;
      console.warn('[objects] refresh failed', e);
      notify();
      return cache;
    })
    .finally(() => { loadingPromise = null; });
  return loadingPromise;
}

// ─── Public API ─────────────────────────────────────────────────────────
export const objectsApi = {
  /** Sync — то, что есть в кэше; на первом вызове стартует фоновая загрузка. */
  list(): ObjectPassport[] {
    if (!hasLoaded && !loadingPromise) void refreshObjects();
    return cache;
  },

  get(id: string): ObjectPassport | undefined {
    return cache.find((o) => o.id === id);
  },

  refresh: refreshObjects,

  getLoadError(): unknown {
    return lastRefreshError;
  },

  /** Работает ли раздел на локальном хранилище (бэкенд ещё не задеплоен). */
  isLocalMode(): boolean {
    return endpointMissing;
  },

  async fetchById(id: string): Promise<ObjectPassport | undefined> {
    if (endpointMissing) return cache.find((o) => o.id === id);
    if (!(await isBackendAvailable())) return cache.find((o) => o.id === id);
    try {
      const raw = await http.get<any>(`/object-passport/${id}`, { expand: 'responsibleEngineer' });
      const obj = mapObject(raw);
      upsert(obj);
      notify();
      return obj;
    } catch (e) {
      if (isMissingEndpoint(e)) endpointMissing = true;
      return cache.find((o) => o.id === id);
    }
  },

  async create(input: Partial<ObjectPassport>): Promise<ObjectPassport> {
    const base: Partial<ObjectPassport> = {
      status: 'lead_inspection',
      system_112_status: 'not_started',
      contacts_on_site: [],
      network_details: emptyNetworkDetails(),
      equipment_list: [],
      attachments: [],
      ...input,
    };

    const createLocal = (): ObjectPassport => {
      const obj = mapObject({
        ...base,
        id: `local_${Date.now()}`,
        created_at: new Date().toISOString(),
      });
      upsert(obj);
      hasLoaded = true;
      saveLocal();
      notify();
      return obj;
    };

    if (endpointMissing) return createLocal();

    try {
      const raw = await http.post<any>('/object-passport', toPayload(base));
      const obj = mapObject(raw);
      upsert(obj);
      notify();
      return obj;
    } catch (e) {
      if (isMissingEndpoint(e)) {
        endpointMissing = true;
        return createLocal();
      }
      throw e;
    }
  },

  async update(id: string, patch: Partial<ObjectPassport>): Promise<ObjectPassport | undefined> {
    const existing = cache.find((o) => o.id === id);
    if (existing) {
      upsert({ ...existing, ...patch } as ObjectPassport);
      notify();
    }
    if (endpointMissing || id.startsWith('local_')) {
      saveLocal();
      return cache.find((o) => o.id === id);
    }
    try {
      const raw = await http.put<any>(`/object-passport/${id}`, toPayload(patch));
      const obj = mapObject(raw);
      upsert(obj);
      notify();
      return obj;
    } catch (e) {
      if (isMissingEndpoint(e)) {
        endpointMissing = true;
        saveLocal();
        return cache.find((o) => o.id === id);
      }
      console.warn('[objects] update failed', e);
      throw e;
    }
  },

  async remove(id: string): Promise<void> {
    cache = cache.filter((o) => o.id !== id);
    notify();
    if (endpointMissing || id.startsWith('local_')) {
      saveLocal();
      return;
    }
    try {
      await http.delete(`/object-passport/${id}`);
    } catch (e) {
      if (isMissingEndpoint(e)) { endpointMissing = true; saveLocal(); return; }
      console.warn('[objects] delete failed', e);
      void refreshObjects();
    }
  },


  /** Загрузка файла в паспорт объекта (категория = раздел вкладки «Медиа»). */
  async uploadAttachment(
    objectId: string,
    file: File,
    category: ObjectAttachmentCategory,
  ): Promise<ObjectAttachment | undefined> {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('entity_type', 'object_passport');
    fd.append('entity_id', objectId);
    fd.append('category', category);
    try {
      const saved = await http.upload<any>('/file', fd);
      const attachment: ObjectAttachment = {
        id: String(saved.id),
        category,
        name: saved.original_name || file.name,
        url: resolveObjectFileUrl(saved.path),
        mime_type: saved.mime_type,
        size: saved.size,
        created_at: saved.created_at || new Date().toISOString(),
      };
      const existing = cache.find((o) => o.id === objectId);
      const attachments = [...(existing?.attachments ?? []), attachment];
      await this.update(objectId, { attachments });
      return attachment;
    } catch (e) {
      console.warn('[objects] upload failed', e);
      return undefined;
    }
  },

  async removeAttachment(objectId: string, attachmentId: string): Promise<void> {
    const existing = cache.find((o) => o.id === objectId);
    if (!existing) return;
    await this.update(objectId, {
      attachments: existing.attachments.filter((a) => a.id !== attachmentId),
    });
    try { await filesApi.delete(attachmentId); } catch { /* ignore */ }
  },

  /**
   * Находит паспорт по адресу (без учёта регистра/пробелов) или создаёт новый.
   * Используется при конвертации лида в проект.
   */
  async ensureForAddress(
    address: string,
    extra?: Partial<ObjectPassport>,
  ): Promise<ObjectPassport | undefined> {
    const norm = address.trim().toLowerCase();
    if (!norm) return undefined;
    if (!hasLoaded) await refreshObjects();
    const found = cache.find((o) => o.address.trim().toLowerCase() === norm);
    if (found) return found;
    try {
      return await this.create({ address: address.trim(), ...extra });
    } catch (e) {
      console.warn('[objects] ensureForAddress failed', e);
      return undefined;
    }
  },

  /**
   * Переносит установленное по проекту оборудование в паспорт объекта.
   * Позиции сопоставляются по source_item_id (id позиции спецификации проекта),
   * поэтому повторный вызов обновляет существующие записи, а не дублирует их.
   */
  async syncProjectEquipment(input: {
    objectId?: string;
    address?: string;
    projectId: string;
    projectNumber?: string;
    installDate?: string;
    warrantyUntil?: string;
    items: Array<{ itemId: string; name: string; quantity?: number; serial?: string }>;
  }): Promise<ObjectPassport | undefined> {
    const items = input.items.filter((i) => (i.name || '').trim());
    if (!items.length) return undefined;

    let passport: ObjectPassport | undefined;
    if (input.objectId) passport = cache.find((o) => o.id === input.objectId);
    if (!passport && input.address) passport = await this.ensureForAddress(input.address);
    if (!passport) return undefined;

    const existing = passport.equipment_list ?? [];
    const next = [...existing];

    items.forEach((item) => {
      const idx = next.findIndex(
        (e) =>
          (e.source_item_id && e.source_item_id === item.itemId) ||
          (e.source_project_id === input.projectId &&
            e.model.trim().toLowerCase() === item.name.trim().toLowerCase()),
      );
      const patch: ObjectEquipmentItem = {
        id: idx >= 0 ? next[idx].id : `e_${input.projectId}_${item.itemId}`,
        model: item.name.trim(),
        quantity: item.quantity,
        serial_number: item.serial || (idx >= 0 ? next[idx].serial_number : '') || '',
        install_date: input.installDate || (idx >= 0 ? next[idx].install_date : '') || '',
        warranty_until: input.warrantyUntil || (idx >= 0 ? next[idx].warranty_until : '') || '',
        source_project_id: input.projectId,
        source_project_number: input.projectNumber,
        source_item_id: item.itemId,
      };
      if (idx >= 0) next[idx] = { ...next[idx], ...patch };
      else next.push(patch);
    });

    return this.update(passport.id, { equipment_list: next });
  },
};


/** Открыть паспорт объекта из любого места приложения. */
export const OPEN_OBJECT_EVENT = 'open-object-passport';

export function openObjectPassport(payload: { id?: string; address?: string }) {
  window.dispatchEvent(new CustomEvent(OPEN_OBJECT_EVENT, { detail: payload }));
}
