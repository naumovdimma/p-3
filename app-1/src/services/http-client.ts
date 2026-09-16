/**
 * Centralized HTTP client for backend API.
 *
 * Development/preview requests use the relative /api path so Vite can proxy
 * them to the Backend application. Production uses the runtime-provided
 * backend origin.
 */
import { getBackendApiBaseUrl } from '@/services/backend-url';

const BASE_URL = getBackendApiBaseUrl();

interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
}

async function request<T>(endpoint: string, opts: RequestOptions = {}): Promise<T> {
  const { params, ...fetchOpts } = opts;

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

  if (res.status === 204) return undefined as T;
  return res.json();
}

export const http = {
  get<T>(endpoint: string, params?: Record<string, string | number | boolean | undefined>) {
    return request<T>(endpoint, { params });
  },
  post<T>(endpoint: string, body?: unknown) {
    return request<T>(endpoint, { method: 'POST', body: body ? JSON.stringify(body) : undefined });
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

/** Check if backend is reachable (cached for session) */
let _backendAvailable: boolean | null = null;

export async function isBackendAvailable(): Promise<boolean> {
  if (_backendAvailable !== null) return _backendAvailable;
  try {
    await http.get('/health');
    _backendAvailable = true;
  } catch {
    _backendAvailable = false;
    console.warn('[API] Backend unavailable, using mock data');
  }
  return _backendAvailable;
}

/** Reset cache (e.g. for retry) */
export function resetBackendCheck() {
  _backendAvailable = null;
}
