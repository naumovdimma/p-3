import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyNetworkDetails, type ObjectPassport } from '@/types/object-passport';
import type { Lead } from '@/types/lead';
import { loadContactDirectory } from './contact-directory';

const mocks = vi.hoisted(() => ({
  objects: [] as ObjectPassport[],
  leads: [] as Lead[],
}));

vi.mock('@/services/object-passports', () => ({
  objectsApi: { list: () => mocks.objects },
}));

vi.mock('@/services/leads-data', () => ({
  getLeads: async () => mocks.leads,
}));

const object = (overrides: Partial<ObjectPassport>): ObjectPassport => ({
  id: 'o1',
  address: 'Москва, ул. Тестовая, 1',
  status: 'active_service',
  verification_status: 'verified',
  contacts_on_site: [],
  system_112_status: 'not_started',
  network_details: emptyNetworkDetails(),
  equipment_list: [],
  attachments: [],
  ...overrides,
});

const lead = (overrides: Partial<Lead>): Lead => ({
  id: '1',
  ...overrides,
} as Lead);

describe('loadContactDirectory — заказчики', () => {
  beforeEach(() => {
    mocks.objects = [];
    mocks.leads = [];
  });

  it('объединяет заказчика из объекта и лида и сохраняет ссылку на лид', async () => {
    mocks.objects = [object({ client_name: 'ООО Ромашка', address: 'Москва' })];
    mocks.leads = [lead({ id: '7', client_name: 'ООО Ромашка', client_inn: '7701234567' })];

    const { customers } = await loadContactDirectory();

    expect(customers).toHaveLength(1);
    expect(customers[0]).toMatchObject({
      label: 'ООО Ромашка',
      inn: '7701234567',
      kind: 'lead',
      sourceId: '7',
      description: 'Заказчик · лид',
    });
  });

  it('не склеивает одинаковые названия с разными ИНН', async () => {
    mocks.objects = [
      object({ id: 'o1', client_name: 'ООО Тест', client_inn: '111' }),
      object({ id: 'o2', client_name: 'ООО Тест', client_inn: '222' }),
    ];

    const { customers } = await loadContactDirectory();

    expect(customers).toHaveLength(2);
    expect(customers.map((entry) => entry.inn).sort()).toEqual(['111', '222']);
  });

  it('помечает заказчика, который есть только в паспорте объекта', async () => {
    mocks.objects = [object({ client_name: 'ООО Объект' })];

    const { customers } = await loadContactDirectory();

    expect(customers[0]).toMatchObject({
      label: 'ООО Объект',
      kind: 'object',
      description: 'Заказчик · объект',
    });
    expect(customers[0].sourceId).toBeUndefined();
  });
});
