/** Resolve a backend file path without changing already usable URLs. */
export function resolveBackendAssetUrl(value?: string | null): string | undefined {
  if (!value) return undefined;
  if (/^(blob:|data:|https?:\/\/|\/\/)/i.test(value)) return value;

  const apiBase = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || window.location.origin;
  const backendOrigin = new URL(apiBase, window.location.origin).origin;
  return new URL(value.startsWith('/') ? value : `/${value}`, backendOrigin).toString();
}
