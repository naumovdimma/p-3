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

/** API requests use the same-origin /api path in every environment. */
export function getBackendApiBaseUrl(): string {
  return API_PATH;
}
