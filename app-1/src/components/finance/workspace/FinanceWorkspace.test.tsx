import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FinanceWorkspace } from './FinanceWorkspace';

const monthlyTestData = vi.hoisted(() => ({ projects: [] as Record<string, unknown>[] }));

vi.mock('@/services/monthly-projects', () => ({
  monthlyApi: { list: () => monthlyTestData.projects, refresh: () => Promise.resolve(monthlyTestData.projects) },
  subscribeMonthly: () => () => undefined,
}));

vi.mock('@/services/api', () => ({
  projectsApi: { getAll: () => Promise.resolve([]) },
}));

describe('FinanceWorkspace', () => {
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
    monthlyTestData.projects = [];
  });

  it('shows the compact finance workspace and defaults to payments', () => {
    render(<FinanceWorkspace />);

    // Section titles are rendered by the shared top app header, not repeated in page content.
    expect(screen.queryByRole('heading', { name: 'Финансы' })).not.toBeInTheDocument();
    expect(screen.getByText('Демо')).toBeInTheDocument();
    expect(screen.getByText('1С не подключена')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Сводка за текущий расчётный месяц' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Платежи/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Реестр платежей')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Договоры и закрытия/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Документы/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Финансы проектов/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Планирование/ })).toBeInTheDocument();
  });

  it('filters overdue receivables and creates a local-only planned payment', async () => {
    render(<FinanceWorkspace />);
    fireEvent.click(screen.getByRole('button', { name: 'Просроченные' }));
    expect(screen.getAllByText('ООО «Альфа-Строй»').length).toBeGreaterThan(0);
    expect(screen.queryAllByText('АО «Финком»')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: /Плановый платёж/ }));
    fireEvent.change(screen.getByPlaceholderText('Название организации'), { target: { value: 'ООО «Тест»' } });
    fireEvent.change(screen.getByLabelText('Сумма, ₽'), { target: { value: '12500' } });
    fireEvent.change(screen.getByPlaceholderText('Связанный проект'), { target: { value: 'Проект демо' } });
    fireEvent.change(screen.getByPlaceholderText('За что платёж'), { target: { value: 'Проверка интерфейса' } });
    fireEvent.click(screen.getByRole('button', { name: 'Добавить демо-запись' }));

    await waitFor(() => expect(screen.getAllByText('ООО «Тест»').length).toBeGreaterThan(0));
    expect(screen.getAllByText('Проект демо').length).toBeGreaterThan(0);
  });

  it('includes real CRM monthly services in the closing summary without changing them', async () => {
    const currentYear = new Date().getFullYear();
    monthlyTestData.projects = [{
      id: 'monthly-crm-1', request_number: 'ТО-CRM-001', title: 'Ежемесячное обслуживание',
      client_name: 'ООО «Тест CRM»', client_inn: '7700000000', monthly_amount: 90000,
      contract_start_date: `${currentYear - 1}-01-01`, contract_end_date: `${currentYear + 1}-12-31`,
      lifecycle_state: 'active', status: 'recurring', cycles: [],
    }];

    render(<FinanceWorkspace />);
    fireEvent.click(screen.getByRole('button', { name: /Ожидают закрытия/ }));

    expect((await screen.findAllByText(/ООО «Тест CRM»/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Ежемесячное обслуживание · CRM/).length).toBeGreaterThan(0);
  });

  it('renders the CRM service list, document register, and project finance tabs', async () => {
    render(<FinanceWorkspace />);

    const activateTab = async (label: RegExp) => {
      const tab = screen.getByRole('tab', { name: label });
      fireEvent.mouseDown(tab, { button: 0 });
      await waitFor(() => expect(tab).toHaveAttribute('aria-selected', 'true'));
    };

    await activateTab(/Договоры и закрытия/);
    expect(screen.getByRole('heading', { name: /Закрытия/ })).toBeInTheDocument();
    expect(screen.getAllByText(/ООО «Альфа-Строй»/).length).toBeGreaterThan(0);

    await activateTab(/Документы/);
    expect(screen.getByRole('columnheader', { name: 'Документ' })).toBeInTheDocument();

    await activateTab(/Финансы проектов/);
    expect(screen.getByRole('columnheader', { name: 'Проект' })).toBeInTheDocument();
  });

  it('shows per-contract outcomes after a demo closing batch', async () => {
    render(<FinanceWorkspace />);
    const closingTab = screen.getByRole('tab', { name: /Договоры и закрытия/ });
    fireEvent.mouseDown(closingTab, { button: 0 });
    await waitFor(() => expect(closingTab).toHaveAttribute('aria-selected', 'true'));

    fireEvent.click(screen.getByRole('checkbox', { name: 'Выбрать все доступные договоры' }));
    fireEvent.click(screen.getByRole('button', { name: /Сформировать закрытия/ }));
    expect(screen.getByRole('heading', { name: 'Проверка готовности закрытий' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Проверить и показать результат' }));
    expect(await screen.findByText('Результат проверки готовности')).toBeInTheDocument();
    expect(screen.getAllByText(/документы не создавались/i).length).toBeGreaterThan(0);
  });

  it('opens the planning tab and shows the sample cash-gap risk', async () => {
    render(<FinanceWorkspace />);
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Планирование/ }), { button: 0 });
    await waitFor(() => expect(screen.getByRole('tab', { name: /Планирование/ })).toHaveAttribute('aria-selected', 'true'));
    expect(await screen.findByRole('heading', { name: 'Платёжный календарь' })).toBeInTheDocument();
    expect(screen.getByText(/Возможный кассовый разрыв/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Разобрать платежи/ }));
    expect(screen.getByText(/Налоговый платёж/)).toBeInTheDocument();
  });
});
