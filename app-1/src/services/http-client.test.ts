import { afterEach, expect, it, vi } from 'vitest';
import { http, isBackendAvailable, resetBackendCheck } from './http-client';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetBackendCheck();
});

it('retries an unconfirmed database and shares the successful readiness check', async () => {
  vi.useFakeTimers();
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ ok: true, db: 'unknown' }))
    .mockResolvedValueOnce(Response.json({ ok: false, db: 'down' }, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ ok: true, db: 'up' }));
  vi.stubGlobal('fetch', fetch);
  const requests = Promise.all([isBackendAvailable(), isBackendAvailable()]);
  await vi.runAllTimersAsync();
  expect(await requests).toEqual([true, true]);
  expect(await isBackendAvailable()).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(fetch.mock.calls[0][0]).toBe('/api/health');
});

it('does not cache an offline database, even with HTTP 200 from a legacy backend', async () => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const fetch = vi.fn().mockImplementation(async () => Response.json({ ok: true, db: 'down' }));
  vi.stubGlobal('fetch', fetch);
  const offline = isBackendAvailable();
  await vi.runAllTimersAsync();
  expect(await offline).toBe(false);
  fetch.mockResolvedValueOnce(Response.json({ ok: true, db: 'up' }));
  expect(await isBackendAvailable()).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(4);
});

function page(data: unknown, current: number, pages: number) {
  return new Response(JSON.stringify(data), { headers: {
    'X-Pagination-Current-Page': String(current),
    'X-Pagination-Page-Count': String(pages),
  } });
}

it('loads every Yii page with the original filters and stops on a full final page', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(page([1, 2], 1, 2)).mockResolvedValueOnce(page([3, 4], 2, 2));
  vi.stubGlobal('fetch', fetch);
  expect(await http.getAll('/task', { project_id: 43 })).toEqual([1, 2, 3, 4]);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[1][0]).toBe('/api/task?project_id=43&page=2');
});

it('does not duplicate the last page when the record count shrinks', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(page([1], 1, 2)).mockResolvedValueOnce(page([1], 1, 1)));
  expect(await http.getAll('/project')).toEqual([1]);
});

it('rejects a partial list when a later page fails', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(page([1], 1, 2)).mockResolvedValueOnce(new Response('', { status: 503 })));
  await expect(http.getAll('/lead')).rejects.toThrow('503');
});
