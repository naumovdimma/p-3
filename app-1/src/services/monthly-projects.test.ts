import { expect, it, vi } from 'vitest';
import { refreshMonthly } from './monthly-projects';
import { http } from './http-client';

vi.mock('./http-client', () => ({ http: { getAll: vi.fn().mockResolvedValue([]) }, isBackendAvailable: async () => true }));
vi.mock('./api', () => ({ filesApi: {} }));

it('keeps the whole contract list when a document has a relative upload path', async () => {
  vi.mocked(http.getAll).mockResolvedValue([
    { id: 1, documents: [{ id: 12, path: 'uploads/contract.pdf', category: 'contract' }] },
    { id: 2 },
  ]);
  const contracts = await refreshMonthly();
  expect(contracts.map(contract => contract.id)).toEqual(['1', '2']);
  expect(contracts[0].documents[0].file_url).toMatch(/\/uploads\/contract\.pdf$/);
});
