import { filesApi } from '@/services/api';

export interface GeneratedContractFile {
  blob: Blob;
  fileName: string;
  mimeType: string;
}

export type ContractSaveTarget =
  | { entityType: 'project'; entityId: string | number; projectId: string | number }
  | { entityType: 'monthly_project'; entityId: string | number };

/** Send both generated formats to the backend as one idempotent multipart request. */
export async function saveContractFilePair(
  target: ContractSaveTarget,
  files: GeneratedContractFile[],
  requestId: string,
  requestFingerprint: string,
): Promise<void> {
  const hasPdf = files.some((file) => file.mimeType === 'application/pdf');
  const hasDocx = files.some((file) => file.mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  if (files.length !== 2 || !hasPdf || !hasDocx) {
    throw new Error('Для договора нужны обе версии: PDF и Word');
  }
  await filesApi.uploadContractPair(target, files, requestId, requestFingerprint);
}
