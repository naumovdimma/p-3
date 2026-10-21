import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FinanceWorkspace } from './FinanceWorkspace';

const monthlyTestData = vi.hoisted(() => ({ projects: [] as Record<string, unknown>[] }));
const financePlanTestData = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[] }));

vi.mock('@/services/monthly-projects', () => ({
  monthlyApi: { list: () => monthlyTestData.projects, refresh: () => Promise.resolve(monthlyTestData.projects) },
  subscribeMonthly: () => () => undefined,
}));

vi.mock('@/services/api', () => ({
  projectsApi: { getAll: () => Promise.resolve([]) },
}));

vi.mock('@/services/finance-plans', () => ({
  financePlansApi: {
    list: () => Promise.resolve(financePlanTestData.rows),
    create: (input: Record<string, unknown>) => {
      const row = { ...input, id: 'plan-test-1', status: 'planned', source: 'CRM' };
      financePlanTestData.rows = [...financePlanTestData.rows, row];
      return Promise.resolve(row);
    },
    update: (id: string, input: Record<string, unknown>) => {
      const row = { ...financePlanTestData.rows.find((item) => item.id === id), ...input, id, status: 'planned', source: 'CRM' };
      financePlanTestData.rows = financePlanTestData.rows.map((item) => item.id === id ? row : item);
      return Promise.resolve(row);
    },
    cancel: (id: string) => {
      const row = { ...financePlanTestData.rows.find((item) => item.id === id), status: 'cancelled' };
      financePlanTestData.rows = financePlanTestData.rows.map((item) => item.id === id ? row : item);
      return Promise.resolve(row);
    },
  },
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
    financePlanTestData.rows = [];
  });

  it('shows the compact finance workspace and defaults to payments', () => {
    render(<FinanceWorkspace />);

    // Section titles are rendered by the shared top app header, not repeated in page content.
    expect(screen.queryByRole('heading', { name: 'Финансы' })).not.toBeInTheDocument();
    expect(screen.getByText('Демо')).toBeInTheDocument();
    expect(screen.getByText('1С не подключена')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Сводка за текущий расчётный месяц' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Платежи/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Демо-сценарии платежей')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Договоры и закрытия/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Документы/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Финансы проектов/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Планирование/ })).toBeInTheDocument();
  });

  it('filters overdue demo receivables and keeps demo payments visibly local', async () => {
    render(<FinanceWorkspace />);
    fireEvent.click(screen.getByRole('button', { name: 'Просроченные' }));
    expect(screen.getAllByText('ООО «Альфа-Строй»').length).toBeGreaterThan(0);
    expect(screen.queryAllByText('АО «Финком»')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Добавить демо' }));
    fireEvent.change(screen.getByPlaceholderText('Название организации'), { target: { value: 'ООО «Тест»' } });
    fireEvent.change(screen.getByLabelText('Сумма, ₽'), { target: { value: '12500' } });
    fireEvent.change(screen.getByPlaceholderText('Связанный проект'), { target: { value: 'Проект демо' } });
    fireEvent.change(screen.getByPlaceholderText('За что платёж'), { target: { value: 'Проверка интерфейса' } });
    fireEvent.click(screen.getByRole('button', { name: 'Добавить демо-пример' }));

    await waitFor(() => expect(screen.getAllByText('ООО «Тест»').length).toBeGreaterThan(0));
    expect(screen.getAllByText('Проект демо').length).toBeGreaterThan(0);
  });

  it('creates, edits, and cancels a CRM plan separately from demo examples', async () => {
    render(<FinanceWorkspace />);
    fireEvent.click(await screen.findByRole('button', { name: 'Плановый платёж' }));
    fireEvent.change(screen.getByPlaceholderText('Название контрагента'), { target: { value: 'ООО «План»' } });
    fireEvent.change(screen.getByLabelText('Сумма, ₽'), { target: { value: '45000' } });
    fireEvent.change(screen.getByPlaceholderText('Связанный проект CRM'), { target: { value: 'Проект CRM' } });
    fireEvent.change(screen.getByPlaceholderText('За что планируется оплата'), { target: { value: 'Плановый платёж' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить план' }));

    expect((await screen.findAllByText('ООО «План»')).length).toBeGreaterThan(0);
    expect(financePlanTestData.rows).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Изменить план ООО «План»' })[0]);
    fireEvent.change(screen.getByLabelText('Сумма, ₽'), { target: { value: '47000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить изменения' }));
    await waitFor(() => expect(financePlanTestData.rows[0].amount).toBe(47000));

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Отменить план ООО «План»' })[0]);
    expect((await screen.findAllByText('Отменён')).length).toBeGreaterThan(0);
  });

  it('shows CRM monthly services separately from unavailable accounting data', async () => {
    const currentYear = new Date().getFullYear();
    monthlyTestData.projects = [{
      id: 'monthly-crm-1', request_number: 'ТО-CRM-001', title: 'Ежемесячное обслуживание',
      client_name: 'ООО «Тест CRM»', client_inn: '7700000000', monthly_amount: 90000,
      contract_start_date: `${currentYear - 1}-01-01`, contract_end_date: `${currentYear + 1}-12-31`,
      lifecycle_state: 'active', status: 'recurring', cycles: [],
    }];

    render(<FinanceWorkspace />);
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Договоры и закрытия/ }), { button: 0 });

    expect((await screen.findAllByText(/ООО «Тест CRM»/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Ежемесячное обслуживание').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Нет актуальных данных').length).toBeGreaterThan(0);
  });

  it('renders the CRM service list, document register, and project finance tabs', async () => {
    render(<FinanceWorkspace />);

    const activateTab = async (label: RegExp) => {
      const tab = screen.getByRole('tab', { name: label });
      fireEvent.mouseDown(tab, { button: 0 });
      await waitFor(() => expect(tab).toHaveAttribute('aria-selected', 'true'));
    };

    await activateTab(/Договоры и закрытия/);
    expect(screen.getByRole('heading', { name: /Контроль ежемесячных закрытий/ })).toBeInTheDocument();
    expect(screen.queryByText(/ООО «Альфа-Строй»/)).not.toBeInTheDocument();

    await activateTab(/Документы/);
    expect(screen.getByRole('columnheader', { name: 'Документ' })).toBeInTheDocument();

    await activateTab(/Финансы проектов/);
    expect(screen.getByRole('columnheader', { name: 'Проект' })).toBeInTheDocument();
  });

  it('does not offer accounting-close actions and marks 1C data as unavailable', async () => {
    render(<FinanceWorkspace />);
    const closingTab = screen.getByRole('tab', { name: /Договоры и закрытия/ });
    fireEvent.mouseDown(closingTab, { button: 0 });
    await waitFor(() => expect(closingTab).toHaveAttribute('aria-selected', 'true'));

    expect(screen.queryByRole('button', { name: /Сформировать закрытия/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /Выбрать все доступные договоры/ })).not.toBeInTheDocument();
    expect(screen.getByText('Документы сформированы')).toBeInTheDocument();
    expect(screen.getAllByText('Нет данных').length).toBeGreaterThan(0);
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

  it('shows saved CRM plans separately from demo planning events', async () => {
    const now = new Date();
    financePlanTestData.rows = [{
      id: 'calendar-plan-1', direction: 'income', counterparty: 'Плановый клиент CRM', purpose: 'Этап проекта',
      projectName: 'Проект календаря', contractNo: '', amount: 1200,
      plannedDate: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
      status: 'planned', source: 'CRM',
    }];
    render(<FinanceWorkspace />);
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Планирование/ }), { button: 0 });

    expect(await screen.findByText('Плановый клиент CRM')).toBeInTheDocument();
    expect(screen.getByText('Планы CRM · не фактическая оплата')).toBeInTheDocument();
    expect(screen.getByText('Демонстрационный сценарий')).toBeInTheDocument();
  });
});
