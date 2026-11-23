import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Lead } from '@/types/lead';
import type { Project } from '@/types/project';
import { convertLead } from '@/services/leads-data';
import { ConvertLeadDialog } from './ConvertLeadDialog';

vi.mock('@/services/leads-data', () => ({
  convertLead: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const lead: Lead = {
  id: '24',
  request_number: 'LD-0024',
  client_name: 'Тестовая организация',
  client_phone: '+7 (999) 123-45-67',
  client_email: 'qa-conversion@example.test',
  client_address: 'Москва, Тестовая улица, 1',
  channel: 'phone',
  status: 'cp_issued',
  work_directions: ['sps', 'soue', 'rspi', 'maintenance'],
  needs_survey: true,
  created_at: '2026-11-23T06:00:00.000Z',
  updated_at: '2026-11-23T06:00:00.000Z',
};

const convertedProject = {
  id: '222',
  request_number: 'ЗВ-000001',
  title: 'Тестовая организация',
  client_name: 'Тестовая организация',
  lead_channel: 'phone',
  address: 'Москва, Тестовая улица, 1',
  priority: 'medium',
  column: 'cp_approval',
  created_at: '2026-11-23T06:00:00.000Z',
  updated_at: '2026-11-23T06:00:00.000Z',
} as unknown as Project;

describe('ConvertLeadDialog', () => {
  it('показывает этап и системы, которые получает новый проект', () => {
    render(
      <ConvertLeadDialog lead={lead} projects={[]} open onOpenChange={vi.fn()} onConverted={vi.fn()} />,
    );

    expect(screen.getByText('Новый проект на этапе «Выставление КП»')).toBeInTheDocument();
    expect(screen.getByText('АПС, СОУЭ, РСПИ')).toBeInTheDocument();
    expect(screen.getByText('контакты, адрес, обследование')).toBeInTheDocument();
    expect(screen.getByText(/Техническое обслуживание — услуга/)).toBeInTheDocument();
  });

  it('создаёт проект и передаёт результат в карточку лида', async () => {
    const onConverted = vi.fn();
    vi.mocked(convertLead).mockResolvedValue({
      lead: { ...lead, status: 'converted', project_id: '222' },
      project: convertedProject,
      conversion: {
        created: true,
        column: 'cp_approval',
        systems: ['fire', 'soue', 'rspi'],
        questionnaire_prefilled: true,
        service_directions: ['maintenance'],
      },
    });

    render(
      <ConvertLeadDialog lead={lead} projects={[]} open onOpenChange={vi.fn()} onConverted={onConverted} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Создать проект' }));

    await waitFor(() => expect(convertLead).toHaveBeenCalledWith('24', undefined));
    await waitFor(() => expect(onConverted).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'converted' }),
      convertedProject,
    ));
  });
});
