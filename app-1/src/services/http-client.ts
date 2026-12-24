/**
 * Centralized HTTP client for backend API.
 *
 * Requests use the relative /api path so Vite can proxy development/preview
 * traffic and the production Nginx can proxy the same path to Backend.
 */
import { getBackendApiBaseUrl } from '@/services/backend-url';

const BASE_URL = getBackendApiBaseUrl();

interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
  onHeaders?: (headers: Headers) => void;
}

async function request<T>(endpoint: string, opts: RequestOptions = {}): Promise<T> {
  const { params, onHeaders, ...fetchOpts } = opts;

  let url = `${BASE_URL}${endpoint}`;
  if (params) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined) qs.set(k, String(v));
    });
    const s = qs.toString();
    if (s) url += `?${s}`;
  }

  const headers: Record<string, string> = {
    'Accept': 'application/json',
    ...(fetchOpts.headers as Record<string, string> || {}),
  };

  // Attach auth token if present
  const token = localStorage.getItem('auth_token');
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (fetchOpts.body && typeof fetchOpts.body === 'string') {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, { ...fetchOpts, headers });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`API ${res.status}: ${text}`);
  }

  onHeaders?.(res.headers);
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const http = {
  /** Yii sends pagination in headers. Requesting a page past the end can repeat the last page. */
  async getAll<T>(endpoint: string, params?: RequestOptions['params']): Promise<T[]> {
    const records: T[] = [];
    let pages = 1;
    for (let page = 1; page <= pages; page++) {
      let actual = page;
      const result = await request<T[] | { items: T[] }>(endpoint, {
        params: page === 1 ? params : { ...params, page },
        onHeaders(headers) {
          const count = Number(headers.get('X-Pagination-Page-Count'));
          if (page === 1 && Number.isSafeInteger(count) && count > 0) pages = count;
          actual = Number(headers.get('X-Pagination-Current-Page')) || page;
        },
      });
      if (actual < page) break;
      const items = Array.isArray(result) ? result : result.items;
      if (!Array.isArray(items)) throw new Error(`Ожидался список записей ${endpoint}`);
      if (!items.length) break;
      records.push(...items);
    }
    return records;
  },
  get<T>(endpoint: string, params?: Record<string, string | number | boolean | undefined>) {
    return request<T>(endpoint, { params });
  },
  post<T>(endpoint: string, body?: unknown, options?: { signal?: AbortSignal }) {
    return request<T>(endpoint, { method: 'POST', body: body ? JSON.stringify(body) : undefined, signal: options?.signal });
  },
  put<T>(endpoint: string, body?: unknown) {
    return request<T>(endpoint, { method: 'PUT', body: body ? JSON.stringify(body) : undefined });
  },
  patch<T>(endpoint: string, body?: unknown) {
    return request<T>(endpoint, { method: 'PATCH', body: body ? JSON.stringify(body) : undefined });
  },
  delete<T>(endpoint: string) {
    return request<T>(endpoint, { method: 'DELETE' });
  },
  /** Upload file as multipart form-data */
  upload<T>(endpoint: string, formData: FormData) {
    return request<T>(endpoint, { method: 'POST', body: formData });
  },
};

/**
 * Check if backend is reachable without poisoning the whole session after a
 * short startup hiccup. The preview can briefly return a gateway/process error
 * while the backend container is coming up; caching that first failure made
 * objects and projects stay empty until a full page reload.
 */
let _backendAvailable: boolean | null = null;
let _backendCheckedAt = 0;
let _backendCheckPromise: Promise<boolean> | null = null;
const BACKEND_CHECK_TTL_MS = 15_000;
const BACKEND_CHECK_DELAYS_MS = [0, 250, 750] as const;

export async function isBackendAvailable(): Promise<boolean> {
  const fresh = _backendAvailable === true && Date.now() - _backendCheckedAt < BACKEND_CHECK_TTL_MS;
  if (fresh) return true;
  if (_backendCheckPromise) return _backendCheckPromise;

  _backendCheckPromise = (async () => {
    for (const delay of BACKEND_CHECK_DELAYS_MS) {
      if (delay > 0) await new Promise(resolve => globalThis.setTimeout(resolve, delay));
      try {
        const health = await http.get<{ ok: boolean; db: string }>('/health');
        if (health?.ok !== true || health.db !== 'up') continue;
        _backendAvailable = true;
        _backendCheckedAt = Date.now();
        return true;
      } catch {
        // A preview/backend container may still be starting. Retry a couple
        // of times before letting the caller use its existing fallback.
      }
    }

    _backendAvailable = null;
    _backendCheckedAt = 0;
    console.warn('[API] Backend unavailable after retries; data loading will be retried on the next request');
    return false;
  })().finally(() => {
    _backendCheckPromise = null;
  });

  return _backendCheckPromise;
}

/** Reset cache (e.g. for retry) */
export function resetBackendCheck() {
  _backendAvailable = null;
  _backendCheckedAt = 0;
  _backendCheckPromise = null;
}
