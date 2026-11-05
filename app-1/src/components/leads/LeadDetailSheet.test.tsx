import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Lead } from '@/types/lead';

const mocks = vi.hoisted(() => ({
  updateLead: vi.fn(),
}));

vi.mock('@/services/leads-data', () => ({
  updateLead: mocks.updateLead,
}));

vi.mock('@/services/api', () => ({
  projectsApi: { getAll: vi.fn().mockResolvedValue([]) },
}));

vi.mock('@/services/object-passports', () => ({
  objectsApi: { list: () => [], refresh: vi.fn().mockResolvedValue([]) },
  subscribeObjects: () => () => {},
  openObjectPassport: vi.fn(),
}));

vi.mock('@/components/leads/LeadActivityPanel', () => ({
  LeadActivityPanel: () => null,
}));

vi.mock('@/components/comments/EntityComments', () => ({
  EntityComments: () => null,
}));

import { LeadDetailSheet } from './LeadDetailSheet';

const LEAD: Lead = {
  id: '5',
  request_number: 'LD-0005',
  client_name: 'Тестовый лид',
  client_phone: '+7 (100) 000-00-00',
  phones: [],
  client_email: 'Mail@mail.ru',
  emails: [],
  channel: 'phone',
  status: 'new',
  created_at: '2026-11-05T06:59:35.000Z',
  updated_at: '2026-11-05T06:59:35.000Z',
};

describe('LeadDetailSheet contacts', () => {
  beforeAll(() => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
  });

  afterAll(() => vi.unstubAllGlobals());

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateLead.mockImplementation(async (_id: string, data: Partial<Lead>) => ({
      ...LEAD,
      ...data,
    }));
  });

  it('saves added phone and email as full lists', async () => {
    render(
      <LeadDetailSheet
        lead={LEAD}
        open
        onOpenChange={vi.fn()}
        onLeadUpdate={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Редактировать' }));

    let addButtons = screen.getAllByRole('button', { name: 'Добавить' });
    expect(addButtons).toHaveLength(2);
    fireEvent.click(addButtons[0]);

    addButtons = screen.getAllByRole('button', { name: 'Добавить' });
    fireEvent.click(addButtons[1]);

    const phoneInputs = screen.getAllByPlaceholderText('+7 (999) 123-45-67');
    fireEvent.change(phoneInputs[1], { target: { value: '+7 (900) 111-22-33' } });

    const emailInputs = screen.getAllByPlaceholderText('email@example.com');
    fireEvent.change(emailInputs[1], { target: { value: 'extra@mail.ru' } });

    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    await waitFor(() => expect(mocks.updateLead).toHaveBeenCalledTimes(1));
    expect(mocks.updateLead).toHaveBeenCalledWith('5', expect.objectContaining({
      phones: ['+7 (100) 000-00-00', '+7 (900) 111-22-33'],
      emails: ['Mail@mail.ru', 'extra@mail.ru'],
    }));
  });
});
