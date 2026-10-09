import { describe, expect, it, vi } from 'vitest';
import { ContractFileSaveError, saveContractFilePair, type GeneratedContractFile } from './contract-file-persistence';

const files: GeneratedContractFile[] = [
  { blob: new Blob(['pdf']), fileName: 'contract.pdf', mimeType: 'application/pdf' },
  { blob: new Blob(['docx']), fileName: 'contract.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
];

describe('saveContractFilePair', () => {
  it('saves both formats without cleanup on success', async () => {
    const upload = vi.fn().mockResolvedValueOnce('pdf-id').mockResolvedValueOnce('docx-id');
    const remove = vi.fn();

    await saveContractFilePair(files, upload, remove);

    expect(upload).toHaveBeenCalledTimes(2);
    expect(remove).not.toHaveBeenCalled();
  });

  it('removes an already uploaded file if the second format fails', async () => {
    const upload = vi.fn().mockResolvedValueOnce('pdf-id').mockRejectedValueOnce(new Error('upload failed'));
    const remove = vi.fn().mockResolvedValue(undefined);

    await expect(saveContractFilePair(files, upload, remove)).rejects.toMatchObject<Partial<ContractFileSaveError>>({
      name: 'ContractFileSaveError',
      cleanupFailed: false,
    });
    expect(remove).toHaveBeenCalledExactlyOnceWith('pdf-id');
  });

  it('reports when rollback itself fails so the user can check for a partial file', async () => {
    const upload = vi.fn().mockResolvedValueOnce('pdf-id').mockRejectedValueOnce(new Error('upload failed'));
    const remove = vi.fn().mockRejectedValue(new Error('delete failed'));

    await expect(saveContractFilePair(files, upload, remove)).rejects.toMatchObject<Partial<ContractFileSaveError>>({
      name: 'ContractFileSaveError',
      cleanupFailed: true,
    });
    expect(remove).toHaveBeenCalledExactlyOnceWith('pdf-id');
  });
});
