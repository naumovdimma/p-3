import { afterEach, describe, expect, it, vi } from 'vitest';
import { filesApi } from '@/services/api';
import { saveContractFilePair, type GeneratedContractFile } from './contract-file-persistence';

const files: GeneratedContractFile[] = [
  { blob: new Blob(['pdf']), fileName: 'contract.pdf', mimeType: 'application/pdf' },
  { blob: new Blob(['docx']), fileName: 'contract.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
];

afterEach(() => vi.restoreAllMocks());

describe('saveContractFilePair', () => {
  it('sends the whole PDF/DOCX pair in one idempotent API operation', async () => {
    const save = vi.spyOn(filesApi, 'uploadContractPair').mockResolvedValue(undefined);
    const target = { entityType: 'project' as const, entityId: '42', projectId: '42' };

    await saveContractFilePair(target, files, 'ec346c27-19eb-4bbd-94f9-9df68cf9934e', 'stable-contract-input');

    expect(save).toHaveBeenCalledExactlyOnceWith(target, files, 'ec346c27-19eb-4bbd-94f9-9df68cf9934e', 'stable-contract-input');
  });

  it('rejects an incomplete pair before making a request', async () => {
    const save = vi.spyOn(filesApi, 'uploadContractPair').mockResolvedValue(undefined);

    await expect(saveContractFilePair(
      { entityType: 'monthly_project', entityId: '12' },
      [files[0]],
      'ec346c27-19eb-4bbd-94f9-9df68cf9934e',
      'stable-contract-input',
    )).rejects.toThrow('PDF и Word');
    expect(save).not.toHaveBeenCalled();
  });
});
