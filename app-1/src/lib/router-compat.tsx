import { useCallback, useMemo } from 'react';
import { useRouter, useRouterState } from '@tanstack/react-router';

type NavigateOptions = { replace?: boolean };

/** Small compatibility boundary for legacy components while they move to TanStack Router. */
export function useNavigate() {
  const router = useRouter();
  return useCallback((to: string, options: NavigateOptions = {}) => {
    const url = new URL(to, window.location.origin);
    return router.navigate({
      to: url.pathname as never,
      search: Object.fromEntries(url.searchParams.entries()) as never,
      replace: options.replace,
    });
  }, [router]);
}

export function useLocation() {
  return useRouterState({ select: (state) => state.location });
}

export function useSearchParams() {
  const router = useRouter();
  const search = useRouterState({ select: (state) => state.location.search });
  const params = useMemo(() => new URLSearchParams(
    Object.entries(search as Record<string, unknown>)
      .filter(([, value]) => value != null)
      .map(([key, value]) => [key, String(value)]),
  ), [search]);

  const setSearchParams = useCallback((next: Record<string, string> | URLSearchParams, options: NavigateOptions = {}) => {
    const values = next instanceof URLSearchParams ? Object.fromEntries(next.entries()) : next;
    return router.navigate({
      search: values as never,
      replace: options.replace,
    });
  }, [router]);

  return [params, setSearchParams] as const;
}
