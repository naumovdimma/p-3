import { filesApi } from '@/services/api';

export interface GeneratedContractFile {
  blob: Blob;
  fileName: string;
  mimeType: string;
}

export class ContractFileSaveError extends Error {
  constructor(message: string, readonly cleanupFailed = false) {
    super(message);
    this.name = 'ContractFileSaveError';
  }
}

/** Save the PDF/DOCX pair as one user-visible operation; roll back partial uploads. */
export async function saveContractFilePair(
  files: GeneratedContractFile[],
  upload: (file: GeneratedContractFile) => Promise<string>,
  remove: (fileId: string) => Promise<void>,
): Promise<void> {
  const uploadedIds: string[] = [];
  try {
    for (const file of files) {
      uploadedIds.push(await upload(file));
    }
  } catch (error) {
    const cleanup = await Promise.allSettled(uploadedIds.map((id) => remove(id)));
    const cleanupFailed = cleanup.some((result) => result.status === 'rejected');
    const detail = error instanceof Error ? error.message : 'Unknown upload error';
    throw new ContractFileSaveError(
      cleanupFailed
        ? `Contract upload failed and partial-file cleanup failed: ${detail}`
        : `Contract upload failed; partial files were removed: ${detail}`,
      cleanupFailed,
    );
  }
}

/** Project-card adapter for the shared pair-saving/rollback behavior. */
export function saveProjectContractFilePair(projectId: string, files: GeneratedContractFile[]): Promise<void> {
  return saveContractFilePair(
    files,
    async (file) => {
      const saved = await filesApi.upload(
        projectId,
        new File([file.blob], file.fileName, { type: file.mimeType }),
        'contract_draft',
      );
      return saved.id;
    },
    filesApi.deleteStrict,
  );
}
