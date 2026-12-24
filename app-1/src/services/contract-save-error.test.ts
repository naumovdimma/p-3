import { describe, expect, it } from 'vitest';
import { contractFileUploadErrorMessage, contractSaveErrorMessage } from './contract-save-error';

describe('contractSaveErrorMessage', () => {
  it('explains an expired session without exposing the API response', () => {
    expect(contractSaveErrorMessage(new Error('API 401: private response text'), true)).toContain('Сессия истекла');
    expect(contractSaveErrorMessage(new Error('API 401: private response text'), true)).not.toContain('private response text');
  });

  it('distinguishes insufficient permissions from an uncertain save outcome', () => {
    expect(contractSaveErrorMessage(new Error('API 403: details'), true)).toContain('Недостаточно прав');
  });

  it('asks the user to verify a contract pair after a conflict', () => {
    expect(contractSaveErrorMessage(new Error('API 409: details'), true)).toContain('проверьте документы в карточке');
  });

  it('keeps the retry-safe message for an uncertain server or network failure', () => {
    const message = contractSaveErrorMessage(new TypeError('Failed to fetch'), true);
    expect(message).toContain('защищена от дубликатов');
  });

  it('does not claim a server save was attempted for a generation failure', () => {
    expect(contractSaveErrorMessage(new Error('PDF generation failed'), false)).toContain('Не удалось сформировать');
  });

  it('does not suggest an idempotent retry when the backend health check prevented sending', () => {
    expect(contractSaveErrorMessage(new Error('Бэкенд недоступен — договор не сохранён'), true)).toContain('Договор не отправлен');
  });

  it('explains a permission rejection for a single-file contract upload', () => {
    expect(contractFileUploadErrorMessage(new Error('API 403: details'), 'signed.pdf')).toContain('Недостаточно прав');
  });

  it('does not advise a blind retry for a single-file contract upload', () => {
    expect(contractFileUploadErrorMessage(new TypeError('Failed to fetch'), 'signed.pdf')).toContain('проверьте документы в карточке');
  });
});
