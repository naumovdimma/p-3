const API_PATH = '/api';

/**
 * Normalize the configured backend value to an origin. The runtime variable is
 * normally an origin, but accepting a trailing /api keeps the final API path
 * stable if the value is supplied with that suffix.
 */
export function getBackendOrigin(): string {
  return String(import.meta.env.VITE_BACKEND_URL || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api$/i, '');
}

/**
 * API requests use the Vite proxy in development/preview and the configured
 * backend origin in production. There is deliberately no external fallback.
 */
export function getBackendApiBaseUrl(): string {
  if (import.meta.env.DEV) return API_PATH;

  const origin = getBackendOrigin();
  return origin ? `${origin}${API_PATH}` : API_PATH;
}
