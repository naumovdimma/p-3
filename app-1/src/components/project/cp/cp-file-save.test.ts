import { describe, expect, it, vi } from 'vitest';
import { saveCpFile } from './cp-file-save';

const pause = () => Promise.resolve();

describe('saveCpFile', () => {
  it('reports a plain upload as saved on the first attempt', async () => {
    const upload = vi.fn().mockResolvedValue(undefined);
    const exists = vi.fn().mockResolvedValue(false);

    await expect(saveCpFile({ upload, exists, pause })).resolves.toBe('uploaded');
    expect(upload).toHaveBeenCalledTimes(1);
    expect(exists).not.toHaveBeenCalled();
  });

  it('accepts a file the server saved even when the response was lost', async () => {
    const upload = vi.fn().mockRejectedValue(new Error('Failed to fetch'));
    const exists = vi.fn().mockResolvedValue(true);

    await expect(saveCpFile({ upload, exists, pause })).resolves.toBe('recovered');
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('retries once when the file is really missing', async () => {
    const upload = vi.fn()
      .mockRejectedValueOnce(new Error('Failed to fetch'))
      .mockResolvedValueOnce(undefined);
    const exists = vi.fn().mockResolvedValue(false);

    await expect(saveCpFile({ upload, exists, pause })).resolves.toBe('uploaded');
    expect(upload).toHaveBeenCalledTimes(2);
  });

  it('throws the upload error when neither attempt saved the file', async () => {
    const failure = new Error('API 500: Server error');
    const upload = vi.fn().mockRejectedValue(failure);
    const exists = vi.fn().mockRejectedValue(new Error('offline'));

    await expect(saveCpFile({ upload, exists, pause })).rejects.toBe(failure);
    expect(upload).toHaveBeenCalledTimes(2);
  });
});
