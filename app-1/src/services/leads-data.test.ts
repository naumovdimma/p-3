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

import { convertLead, updateLead } from './leads-data';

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

describe('convertLead', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.available.mockResolvedValue(true);
  });

  it('returns the project with the transferred systems, stage and questionnaire', async () => {
    mocks.post.mockResolvedValue({
      lead: { id: 24, name: 'Тестовая организация', status: 'converted', project_id: 222 },
      project: {
        id: 222,
        request_number: 'ЗВ-000001',
        title: 'Тестовая организация',
        client_name: 'Тестовая организация',
        address: 'Москва, Тестовая улица, 1',
        column: 'cp_approval',
        lead_channel: 'phone',
        sites: [{ id: 'lead-24', address: 'Москва, Тестовая улица, 1', systems: ['fire', 'soue'] }],
        stageData: [],
        questionnaire: { project_id: 222, data: { needs_survey: true, survey_stage: 'before_cp' } },
      },
      conversion: {
        created: true,
        column: 'cp_approval',
        systems: ['fire', 'soue'],
        questionnaire_prefilled: true,
        service_directions: ['maintenance'],
      },
    });

    const result = await convertLead('24');

    expect(mocks.post).toHaveBeenCalledWith('/lead/24/convert', {});
    expect(result.project.column).toBe('cp_approval');
    expect(result.project.sites?.[0]?.systems).toEqual(['fire', 'soue']);
    expect(result.project.sales.questionnaire_filled).toBe(true);
    expect(result.conversion).toMatchObject({ created: true, systems: ['fire', 'soue'] });
  });
});
