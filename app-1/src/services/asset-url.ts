import { getBackendOrigin } from '@/services/backend-url';

/** Resolve a backend file path without changing already usable URLs. */
export function resolveBackendAssetUrl(value?: string | null): string | undefined {
  if (!value) return undefined;

  if (/^(https?:\/\/|\/\/)/i.test(value)) {
    // Backend responses may contain an absolute upload URL from another
    // environment. In production, route uploaded files through this app's
    // same-origin proxy instead of sending the browser to that origin.
    if (import.meta.env.PROD) {
      try {
        const parsed = new URL(value);
        if (parsed.pathname.startsWith('/uploads/')) {
          return `${parsed.pathname}${parsed.search}${parsed.hash}`;
        }
      } catch {
        // Preserve an unusual but otherwise usable URL below.
      }
    }
    return value;
  }
  if (/^(blob:|data:)/i.test(value)) return value;

  const relativePath = value.startsWith('/') ? value : `/${value}`;

  // Production serves API assets through the same-origin Nginx proxy. This
  // avoids relying on a compile-time backend URL in the static bundle.
  if (import.meta.env.PROD) return relativePath;

  // In development/preview, Vite proxies /api but not /uploads, so keep file
  // links on the directly configured Backend origin.
  const configuredOrigin = getBackendOrigin();
  const frontendOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const backendOrigin = configuredOrigin || frontendOrigin;
  if (!backendOrigin) return relativePath;
  return new URL(relativePath, backendOrigin).toString();
}
