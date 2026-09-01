/** Resolve a backend file path without changing already usable URLs. */
export function resolveBackendAssetUrl(value?: string | null): string | undefined {
  if (!value) return undefined;
  if (/^(blob:|data:|https?:\/\/|\/\/)/i.test(value)) return value;

  // Keep uploaded assets on the API origin in preview as well. Falling back
  // to window.location would resolve /uploads to the SPA and return index.html.
  const apiBase = import.meta.env.VITE_BACKEND_URL || import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || 'https://backend-lly-crm.ruyou.ru/api';
  const backendOrigin = new URL(apiBase, window.location.origin).origin;
  return new URL(value.startsWith('/') ? value : `/${value}`, backendOrigin).toString();
}
