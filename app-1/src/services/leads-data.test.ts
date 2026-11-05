import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  available: vi.fn(),
  patch: vi.fn(),
  post: vi.fn(),
}));

vi.mock('@/services/http-client', () => ({
  isBackendAvailable: mocks.available,
  http: {
    patch: mocks.patch,
    post: mocks.post,
  },
}));

import { updateLead } from './leads-data';

describe('updateLead', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.available.mockResolvedValue(true);
  });

  it('sends every phone and email while keeping the primary scalar', async () => {
    mocks.patch.mockResolvedValue({ id: 7, name: 'Лид' });

    await updateLead('7', {
      client_phone: '+7 900 000-00-01',
      phones: ['+7 900 000-00-01', '+7 900 000-00-02'],
      client_email: 'qa1@example.com',
      emails: ['qa1@example.com', 'qa2@example.com'],
    });

    expect(mocks.patch).toHaveBeenCalledWith('/lead/7', expect.objectContaining({
      phone: '+7 900 000-00-01',
      phones: ['+7 900 000-00-01', '+7 900 000-00-02'],
      email: 'qa1@example.com',
      emails: ['qa1@example.com', 'qa2@example.com'],
    }));
  });

  it('does not hide a backend validation error behind a fake successful save', async () => {
    mocks.patch.mockRejectedValue(new Error('API 422: [{"field":"emails","message":"Указан некорректный email"}]'));

    await expect(updateLead('7', { emails: ['kjhsf;vh@mail.ru'] }))
      .rejects.toThrow('API 422');
  });

  it('does not report success when the backend is unavailable', async () => {
    mocks.available.mockResolvedValue(false);

    await expect(updateLead('7', { client_name: 'Лид' }))
      .rejects.toThrow('Сервер недоступен');
    expect(mocks.patch).not.toHaveBeenCalled();
  });
});
