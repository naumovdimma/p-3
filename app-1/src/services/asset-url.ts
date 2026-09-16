import { getBackendOrigin } from '@/services/backend-url';

/** Resolve a backend file path without changing already usable URLs. */
export function resolveBackendAssetUrl(value?: string | null): string | undefined {
  if (!value) return undefined;
  if (/^(blob:|data:|https?:\/\/|\/\/)/i.test(value)) return value;

  // Keep uploaded assets on the API origin in preview as well. Falling back
  // to the current frontend origin is safer than using an unrelated service
  // when the runtime backend value is missing.
  const configuredOrigin = getBackendOrigin();
  const frontendOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const backendOrigin = configuredOrigin || frontendOrigin;
  if (!backendOrigin) return value.startsWith('/') ? value : `/${value}`;
  return new URL(value.startsWith('/') ? value : `/${value}`, backendOrigin).toString();
}
