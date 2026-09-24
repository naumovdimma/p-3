import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Lead } from '@/types/lead';
import { getLeads, getManagers } from '@/services/leads-data';
import { LeadsPage } from './LeadsPage';

vi.mock('@/lib/router-compat', () => ({
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
}));
vi.mock('@/services/leads-data', () => ({
  getLeads: vi.fn(),
  getManagers: vi.fn(),
}));
vi.mock('@/services/api', () => ({
  projectsApi: { getById: vi.fn() },
}));
vi.mock('./NewLeadModal', () => ({ NewLeadModal: () => null }));
vi.mock('./LeadDetailSheet', () => ({
  LeadDetailSheet: ({ lead }: { lead: Lead | null }) => <div data-testid="selected-lead">{lead?.client_name || ''}</div>,
}));
vi.mock('@/components/project/ProjectSheet', () => ({ ProjectSheet: () => null }));

const sampleLeads: Lead[] = [
  {
    id: '101', request_number: 'LD-0101', client_name: 'Новая компания', channel: 'phone', status: 'new',
    created_at: '2026-09-24T08:00:00.000Z', updated_at: '2026-09-24T08:00:00.000Z',
  },
  {
    id: '102', request_number: 'LD-0102', client_name: 'Компания в работе', channel: 'cold_call', status: 'called',
    created_at: '2026-09-23T08:00:00.000Z', updated_at: '2026-09-23T08:00:00.000Z',
  },
  {
    id: '103', request_number: 'LD-0103', client_name: 'Сконвертированная компания', channel: 'email', status: 'converted',
    created_at: '2026-09-22T08:00:00.000Z', updated_at: '2026-09-22T08:00:00.000Z',
  },
];

function rowCount() {
  return screen.getAllByRole('row').length - 1; // exclude table header
}

describe('LeadsPage mobile filters', () => {
  beforeEach(() => {
    vi.mocked(getLeads).mockResolvedValue(sampleLeads);
    vi.mocked(getManagers).mockResolvedValue([]);
  });

  it('opens filtered lists from summary cards and funnel stages, and opens a lead card', async () => {
    render(<LeadsPage />);
    await waitFor(() => expect(rowCount()).toBe(3));

    fireEvent.click(screen.getByRole('button', { name: 'Новые 1' }));
    await waitFor(() => expect(rowCount()).toBe(1));

    fireEvent.click(screen.getByRole('button', { name: 'В работе 1' }));
    await waitFor(() => expect(rowCount()).toBe(1));

    fireEvent.click(screen.getByRole('button', { name: 'Сконвертированы 1' }));
    await waitFor(() => expect(rowCount()).toBe(1));

    fireEvent.click(screen.getByRole('button', { name: 'Всего лидов 3' }));
    await waitFor(() => expect(rowCount()).toBe(3));

    fireEvent.click(screen.getByRole('button', { name: 'Дозвон 1' }));
    await waitFor(() => expect(rowCount()).toBe(1));
    fireEvent.click(screen.getByRole('button', { name: /LD-0102 Компания в работе/ }));
    expect(screen.getByTestId('selected-lead')).toHaveTextContent('Компания в работе');
  });

  it('shows a loading state instead of a false empty list while the request is pending', async () => {
    let finishLoading: ((leads: Lead[]) => void) | undefined;
    vi.mocked(getLeads).mockReturnValueOnce(new Promise(resolve => { finishLoading = resolve; }));

    render(<LeadsPage />);
    expect(screen.getByRole('status')).toHaveTextContent('Загружаем список лидов');
    expect(screen.queryByText('Лиды не найдены')).not.toBeInTheDocument();

    finishLoading?.([]);
    expect(await screen.findAllByText('Лиды не найдены')).not.toHaveLength(0);
  });
});
