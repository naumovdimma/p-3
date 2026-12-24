import { afterEach, expect, it, vi } from 'vitest';
import { http } from './http-client';

afterEach(() => { vi.unstubAllGlobals(); });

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
