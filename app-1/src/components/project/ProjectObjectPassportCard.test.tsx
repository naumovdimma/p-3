import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Project } from '@/types/project';
import { ProjectObjectPassportCard } from './ProjectObjectPassportCard';

const registryObject = {
  id: '77',
  address: 'Москва, Тестовая улица, 1',
  client_name: 'Тестовая организация',
  client_inn: '7700000001',
  status: 'lead_inspection',
  verification_status: 'verified',
  system_112_status: 'not_started',
  contacts_on_site: [],
  network_details: { ip_addresses: [], sim_numbers: [] },
  equipment_list: [],
  attachments: [],
};

const create = vi.fn();

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('@/services/object-passports', () => ({
  objectsApi: {
    list: () => [registryObject],
    refresh: () => Promise.resolve([registryObject]),
    get: (id: string) => (String(id) === registryObject.id ? registryObject : undefined),
    create: (...args: unknown[]) => create(...args),
  },
  subscribeObjects: () => () => {},
  openObjectPassport: vi.fn(),
}));

vi.mock('@/components/objects/ObjectSearchSelect', () => ({
  ObjectSearchSelect: ({ onChange }: { onChange: (ids: string[]) => void }) => (
    <button type="button" onClick={() => onChange([registryObject.id])}>выбрать объект</button>
  ),
}));

function makeProject(patch: Partial<Project> = {}): Project {
  return {
    id: '301',
    request_number: 'ЗВ-000301',
    title: 'Тестовая организация',
    client_name: 'Тестовая организация',
    lead_id: '24',
    address: 'Москва, Примерная улица, 5',
    sites: [
      { id: 'lead-24', address: 'Москва, Примерная улица, 5' },
      { id: 'site-2', address: 'Москва, Другая улица, 9' },
    ],
    ...patch,
  } as unknown as Project;
}

describe('ProjectObjectPassportCard', () => {
  it('привязывает выбранный объект к проекту', async () => {
    const onProjectUpdate = vi.fn();
    await act(async () => { render(<ProjectObjectPassportCard project={makeProject()} onProjectUpdate={onProjectUpdate} />); });

    expect(screen.getByText(/Объект не привязан/)).toBeTruthy();

    fireEvent.click(screen.getByText('выбрать объект'));

    expect(onProjectUpdate).toHaveBeenCalledTimes(1);
    const updates = onProjectUpdate.mock.calls[0][0];
    expect(updates.object_id).toBe('77');
    expect(updates.sites).toEqual(makeProject().sites);
  });

  it('создаёт объект по адресу проекта и привязывает его', async () => {
    const onProjectUpdate = vi.fn();
    create.mockResolvedValue({ ...registryObject, id: '88', address: 'Москва, Примерная улица, 5' });

    await act(async () => { render(<ProjectObjectPassportCard project={makeProject()} onProjectUpdate={onProjectUpdate} />); });
    fireEvent.click(screen.getByText('Создать объект по адресу проекта'));

    await waitFor(() => expect(onProjectUpdate).toHaveBeenCalled());
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      address: 'Москва, Примерная улица, 5',
      client_name: 'Тестовая организация',
      client_id: '24',
    }));
    expect(onProjectUpdate.mock.calls[0][0].object_id).toBe('88');
    expect(onProjectUpdate.mock.calls[0][0].sites[0].object_id).toBe('88');
  });

  it('в режиме только для чтения не предлагает привязку', async () => {
    await act(async () => { render(<ProjectObjectPassportCard project={makeProject()} onProjectUpdate={vi.fn()} readOnly />); });

    expect(screen.queryByText('выбрать объект')).toBeNull();
    expect(screen.queryByText('Создать объект по адресу проекта')).toBeNull();
  });
});
