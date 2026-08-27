import type { TaskStatus, TaskAttachment, ProjectSubTask } from '@/types/project-tasks';
import { http } from './http-client';

/**
 * Centralized sync layer for auto-generated (pattern) tasks.
 *
 * Source of truth: backend table `task_status_override` — one row per task_id
 * holding status, deadline, subtasks and attachments. Previously deadline /
 * subtasks / attachments lived only in localStorage, so every user saw a
 * different picture; now they are shared.
 *
 * Local cache: in-memory + localStorage mirror for instant reads and offline
 * fallback. Writes are optimistic and pushed to the server in background.
 * The `task-status-override-changed` event fires after every write.
 */

const LS_KEY = 'task_overrides_v2';
const LEGACY_STATUS_KEY = 'task_status_overrides';
const EVENT = 'task-status-override-changed';
const POLL_INTERVAL_MS = 30_000;

export interface TaskOverride {
  status?: TaskStatus;
  deadline?: string | null;
  subtasks?: ProjectSubTask[];
  attachments?: TaskAttachment[];
}

type Store = Record<string, TaskOverride>;

let cache: Store = loadFromLocalStorage();
let lastSyncedAt: string | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;

function loadFromLocalStorage(): Store {
  try {
    const stored = localStorage.getItem(LS_KEY);
    if (stored) return JSON.parse(stored);
    // One-time migration from the legacy status-only store
    const legacy = localStorage.getItem(LEGACY_STATUS_KEY);
    if (legacy) {
      const parsed: Record<string, TaskStatus> = JSON.parse(legacy);
      const migrated: Store = {};
      Object.entries(parsed).forEach(([id, status]) => { migrated[id] = { status }; });
      return migrated;
    }
    return {};
  } catch { return {}; }
}

function persistLocal() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(cache)); } catch { /* ignore */ }
}

function emit() {
  try { window.dispatchEvent(new Event(EVENT)); } catch { /* ignore */ }
}

function entry(taskId: string): TaskOverride {
  return cache[taskId] || {};
}

function isEmpty(o: TaskOverride): boolean {
  return !o.status
    && (o.deadline === undefined || o.deadline === null)
    && (!o.subtasks || o.subtasks.length === 0)
    && (!o.attachments || o.attachments.length === 0);
}

function write(taskId: string, patch: TaskOverride, payload: Record<string, unknown>) {
  const next = { ...entry(taskId), ...patch };
  if (isEmpty(next)) delete cache[taskId];
  else cache[taskId] = next;
  persistLocal();
  emit();
  http.put('/task-status-override/upsert', { task_id: taskId, ...payload }).catch((e) => {
    console.warn('[task-overrides] upsert failed', e);
  });
}

// ── Status ──────────────────────────────────────────────────────────────

/** Synchronous getter — statuses only, kept for existing call sites. */
export function getTaskStatusOverrides(): Record<string, TaskStatus> {
  const out: Record<string, TaskStatus> = {};
  Object.entries(cache).forEach(([id, o]) => { if (o.status) out[id] = o.status; });
  return out;
}

/** Optimistically update status. Pass `null` to clear the whole override row. */
export function saveTaskStatusOverride(taskId: string, status: TaskStatus | null) {
  if (status === null) {
    delete cache[taskId];
    persistLocal();
    emit();
    http.delete(`/task-status-override/${encodeURIComponent(taskId)}`).catch((e) => {
      console.warn('[task-overrides] delete failed', e);
    });
    return;
  }
  write(taskId, { status }, { status });
}

// ── Deadlines ───────────────────────────────────────────────────────────

export function getTaskDeadlineOverrides(): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  Object.entries(cache).forEach(([id, o]) => {
    if (o.deadline !== undefined) out[id] = o.deadline;
  });
  return out;
}

export function saveTaskDeadlineOverride(taskId: string, deadline: string | undefined) {
  const value = deadline ?? null;
  write(taskId, { deadline: value }, { deadline: value });
}

// ── Subtasks ────────────────────────────────────────────────────────────

export function getSubtaskOverrides(): Record<string, ProjectSubTask[]> {
  const out: Record<string, ProjectSubTask[]> = {};
  Object.entries(cache).forEach(([id, o]) => {
    if (o.subtasks && o.subtasks.length) out[id] = o.subtasks;
  });
  return out;
}

export function saveSubtaskOverrides(taskId: string, subtasks: ProjectSubTask[]) {
  write(taskId, { subtasks }, { subtasks });
}

// ── Attachments ─────────────────────────────────────────────────────────

export function getTaskAttachments(taskId: string): TaskAttachment[] {
  return entry(taskId).attachments || [];
}

export function saveTaskAttachments(taskId: string, attachments: TaskAttachment[]) {
  write(taskId, { attachments }, { attachments });
}

// ── Sync ────────────────────────────────────────────────────────────────

interface OverrideRow {
  task_id: string;
  status?: TaskStatus | null;
  deadline?: string | null;
  subtasks?: ProjectSubTask[] | null;
  attachments?: TaskAttachment[] | null;
  updated_at?: string;
}

/** Pull all overrides from server and replace the cache (server wins). */
export async function syncFromServer(): Promise<void> {
  try {
    const rows = await http.get<OverrideRow[]>('/task-status-override');
    const next: Store = {};
    let maxUpdated = lastSyncedAt;
    for (const r of rows) {
      if (!r || !r.task_id) continue;
      const o: TaskOverride = {};
      if (r.status) o.status = r.status;
      if (r.deadline !== undefined) o.deadline = r.deadline;
      if (Array.isArray(r.subtasks) && r.subtasks.length) o.subtasks = r.subtasks;
      if (Array.isArray(r.attachments) && r.attachments.length) o.attachments = r.attachments;
      if (!isEmpty(o)) next[r.task_id] = o;
      if (r.updated_at && (!maxUpdated || r.updated_at > maxUpdated)) maxUpdated = r.updated_at;
    }
    const changed = JSON.stringify(next) !== JSON.stringify(cache);
    cache = next;
    persistLocal();
    if (maxUpdated) lastSyncedAt = maxUpdated;
    if (changed) emit();
  } catch (e) {
    console.warn('[task-overrides] sync failed', e);
  }
}

/** Start background polling + listeners. Idempotent. */
export function startStatusOverrideSync() {
  if (pollTimer) return;
  void syncFromServer();
  pollTimer = setInterval(() => { void syncFromServer(); }, POLL_INTERVAL_MS);
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key === LS_KEY) {
        cache = loadFromLocalStorage();
        emit();
      }
    });
    window.addEventListener('focus', () => { void syncFromServer(); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void syncFromServer();
    });
  }
}

export function stopStatusOverrideSync() {
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
}
