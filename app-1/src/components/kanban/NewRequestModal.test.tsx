import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Employee, Project } from '@/types/project';
import { createLead } from '@/services/leads-data';
import { NewRequestModal } from './NewRequestModal';

vi.mock('@/services/contacts-data', () => ({
  searchContacts: vi.fn(async () => []),
}));

vi.mock('@/services/leads-data', () => ({
  createLead: vi.fn(async () => ({ id: '99' })),
}));

vi.mock('@/services/object-passports', () => ({
  objectsApi: {
    list: () => [{
      id: 'o1',
      address: 'Москва, ул. Тестовая, 1',
      client_name: 'ООО Тест',
      status: 'active_service',
      contacts_on_site: [],
    }],
    refresh: async () => {},
    get: () => ({ id: 'o1', address: 'Москва, ул. Тестовая, 1' }),
  },
  subscribeObjects: () => () => {},
}));

const createLeadMock = vi.mocked(createLead);

describe('NewRequestModal — контактное лицо', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('предлагает создать лид, если контакт не найден в базе', async () => {
    render(<NewRequestModal employees={[]} projects={[]} onCreated={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Новый проект/ }));
    const input = await screen.findByPlaceholderText('Начните вводить ФИО...');
    fireEvent.change(input, { target: { value: 'Иван Петров' } });

    const createAction = await screen.findByText(/Создать лид: «Иван Петров»/, {}, { timeout: 2000 });
    fireEvent.click(createAction);

    await waitFor(() => {
      expect(screen.getByText('Новый лид будет создан вместе с проектом.')).toBeInTheDocument();
    });
  });

  it('создаёт лид и связывает его с проектом', async () => {
    const onCreated = vi.fn(async (project: Project) => ({ ...project, id: 'p1' }));
    const employee = { id: 'e1', name: 'Иван Менеджер', role: 'head_manager' } as Employee;
    render(<NewRequestModal employees={[employee]} projects={[]} onCreated={onCreated} />);

    fireEvent.click(screen.getByRole('button', { name: /Новый проект/ }));
    fireEvent.change(await screen.findByPlaceholderText('например, ООО Вектор — сеть складов'), {
      target: { value: 'Тестовый проект' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Найти объект/ }));
    fireEvent.click(await screen.findByText(/Москва, ул. Тестовая, 1/));
    fireEvent.click(await screen.findByText('АПС'));

    fireEvent.change(screen.getByPlaceholderText('Начните вводить ФИО...'), {
      target: { value: 'Пётр Петров' },
    });
    fireEvent.click(await screen.findByText(/Создать лид: «Пётр Петров»/));
    fireEvent.change(screen.getByPlaceholderText('+7 999 123 45 67'), {
      target: { value: '+7 999 111 22 33' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Создать' }));

    await waitFor(() => {
      expect(createLeadMock).toHaveBeenCalledWith(expect.objectContaining({
        client_name: 'Пётр Петров',
        client_phone: '+7 999 111 22 33',
        object_id: 'o1',
      }));
    });
    await waitFor(() => {
      expect(onCreated).toHaveBeenCalledWith(expect.objectContaining({ lead_id: '99' }));
    });
  });
});
