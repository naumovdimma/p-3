import type { TaskStatus } from '@/types/project-tasks';
import { http } from './http-client';

/**
 * Centralized sync layer for auto-task statuses.
 *
 * Source of truth: backend table `task_status_override` (one row per task_id).
 * Local cache: in-memory + localStorage mirror for instant reads and offline fallback.
 *
 * Components keep using the synchronous API (`getTaskStatusOverrides`,
 * `saveTaskStatusOverride`) — writes are optimistic and pushed to the
 * server in the background. The `task-status-override-changed` event fires
 * after every write (local or remote sync) so UI can refresh.
 */

const LS_KEY = 'task_status_overrides';
const EVENT = 'task-status-override-changed';
const POLL_INTERVAL_MS = 30_000;

type Overrides = Record<string, TaskStatus>;

let cache: Overrides = loadFromLocalStorage();
let lastSyncedAt: string | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;

function loadFromLocalStorage(): Overrides {
  try {
    const stored = localStorage.getItem(LS_KEY);
    return stored ? JSON.parse(stored) : {};
  } catch { return {}; }
}

function persistLocal() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(cache)); } catch { /* ignore */ }
}

function emit() {
  try { window.dispatchEvent(new Event(EVENT)); } catch { /* ignore */ }
}

/** Synchronous getter — returns the in-memory cache (kept fresh by syncFromServer). */
export function getTaskStatusOverrides(): Overrides {
  return { ...cache };
}

/**
 * Optimistically update local cache, then push to server.
 * Pass `null` to clear an override.
 */
export function saveTaskStatusOverride(taskId: string, status: TaskStatus | null) {
  if (status === null) {
    delete cache[taskId];
    persistLocal();
    emit();
    http.delete(`/task-status-override/${encodeURIComponent(taskId)}`).catch(e => {
      console.warn('[task-status-override] delete failed', e);
    });
    return;
  }
  cache[taskId] = status;
  persistLocal();
  emit();
  http.put('/task-status-override/upsert', { task_id: taskId, status }).catch(e => {
    console.warn('[task-status-override] upsert failed', e);
  });
}

/** Pull all overrides from server and merge into cache. */
export async function syncFromServer(): Promise<void> {
  try {
    const rows = await http.get<Array<{ task_id: string; status: TaskStatus; updated_at?: string }>>(
      '/task-status-override'
    );
    const next: Overrides = {};
    let maxUpdated = lastSyncedAt;
    for (const r of rows) {
      if (r && r.task_id && r.status) {
        next[r.task_id] = r.status;
        if (r.updated_at && (!maxUpdated || r.updated_at > maxUpdated)) maxUpdated = r.updated_at;
      }
    }
    // Replace cache wholesale — server is the source of truth
    const changed = JSON.stringify(next) !== JSON.stringify(cache);
    cache = next;
    persistLocal();
    if (maxUpdated) lastSyncedAt = maxUpdated;
    if (changed) emit();
  } catch (e) {
    console.warn('[task-status-override] sync failed', e);
  }
}

/** Start background polling + listeners. Idempotent. */
export function startStatusOverrideSync() {
  if (pollTimer) return;
  void syncFromServer();
  pollTimer = setInterval(() => { void syncFromServer(); }, POLL_INTERVAL_MS);
  if (typeof window !== 'undefined') {
    // Cross-tab sync via localStorage mirror
    window.addEventListener('storage', (e) => {
      if (e.key === LS_KEY) {
        cache = loadFromLocalStorage();
        emit();
      }
    });
    // Pull fresh data when user returns to the tab
    window.addEventListener('focus', () => { void syncFromServer(); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void syncFromServer();
    });
  }
}

export function stopStatusOverrideSync() {
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
}
