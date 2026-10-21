import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FinanceWorkspace } from './FinanceWorkspace';

const monthlyTestData = vi.hoisted(() => ({ projects: [] as Record<string, unknown>[] }));
const financePlanTestData = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[] }));
const crmProjectTestData = vi.hoisted(() => ({ projects: [] as Record<string, unknown>[] }));

vi.mock('@/services/monthly-projects', () => ({
  monthlyApi: { list: () => monthlyTestData.projects, refresh: () => Promise.resolve(monthlyTestData.projects) },
  subscribeMonthly: () => () => undefined,
}));

vi.mock('@/services/api', () => ({
  projectsApi: { getAll: () => Promise.resolve(crmProjectTestData.projects) },
}));

vi.mock('@/contexts/RoleContext', () => ({
  useRole: () => ({ role: 'accountant' }),
}));

vi.mock('@/services/finance-plans', () => ({
  financePlansApi: {
    list: () => Promise.resolve(financePlanTestData.rows),
    listAll: () => Promise.resolve(financePlanTestData.rows),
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
    crmProjectTestData.projects = [];
  });

  it('shows the compact finance workspace and defaults to payments', () => {
    render(<FinanceWorkspace />);

    // Section titles are rendered by the shared top app header, not repeated in page content.
    expect(screen.queryByRole('heading', { name: 'Финансы' })).not.toBeInTheDocument();
    expect(screen.getByText('Демо')).toBeInTheDocument();
    expect(screen.getByText('1С не подключена')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Сводка финансового контроля' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Платежи/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Демо-данные · пример платежей')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Договоры и закрытия/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Документы/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Финансы проектов/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Планирование/ })).toBeInTheDocument();
  });

  it('keeps synthetic payment examples outside the accounting register', () => {
    render(<FinanceWorkspace />);
    expect(screen.getByText('Фактические операции пока не получены')).toBeInTheDocument();
    expect(screen.getByText('Демо-данные · пример платежей')).toBeInTheDocument();
    const accountingTable = screen.getAllByRole('table')[0];
    expect(accountingTable).not.toHaveTextContent('ООО «Альфа-Строй»');
    expect(accountingTable).not.toHaveTextContent('АО «Финком»');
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
    crmProjectTestData.projects = [{
      id: 'crm-project-1', request_number: 'PRJ-001', title: 'Существующий проект CRM',
      client_name: 'ООО «Клиент CRM»',
    }];
    render(<FinanceWorkspace />);

    const activateTab = async (label: RegExp) => {
      const tab = screen.getByRole('tab', { name: label });
      fireEvent.mouseDown(tab, { button: 0 });
      await waitFor(() => expect(tab).toHaveAttribute('aria-selected', 'true'));
    };

    await activateTab(/Договоры и закрытия/);
    expect(screen.getByRole('heading', { name: /Контроль ежемесячных закрытий/ })).toBeInTheDocument();
    expect(screen.getByText(/ООО «Альфа-Строй»/)).toBeInTheDocument();

    await activateTab(/Документы/);
    expect(screen.getByRole('heading', { name: /Бухгалтерские документы · 1С/ })).toBeInTheDocument();

    await activateTab(/Финансы проектов/);
    expect(screen.getByRole('columnheader', { name: 'Проект' })).toBeInTheDocument();
    expect(screen.getAllByText('Существующий проект CRM').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Нет данных из 1С').length).toBeGreaterThan(0);
  });

  it('shows synthetic documents separately from the accounting document register', async () => {
    render(<FinanceWorkspace />);
    const documentsTab = screen.getByRole('tab', { name: /Документы/ });
    fireEvent.mouseDown(documentsTab, { button: 0 });
    await waitFor(() => expect(documentsTab).toHaveAttribute('aria-selected', 'true'));
    expect(screen.getByRole('heading', { name: /Бухгалтерские документы · 1С/ })).toBeInTheDocument();
    expect(screen.getByText('Документы из 1С ещё не получены')).toBeInTheDocument();
    expect(screen.getByText(/ДЕМО-1042/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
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

  it('does not calculate an exact balance or claim a cash gap without an opening balance', async () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const plannedDate = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    financePlanTestData.rows = [{
      id: 'pressure-plan', direction: 'expense', counterparty: 'Поставщик CRM', purpose: 'Закупка',
      projectName: 'Проект CRM', contractNo: '', amount: 1000, plannedDate, status: 'planned', source: 'CRM',
    }];
    render(<FinanceWorkspace />);
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Планирование/ }), { button: 0 });
    await waitFor(() => expect(screen.getByRole('tab', { name: /Планирование/ })).toHaveAttribute('aria-selected', 'true'));
    expect(await screen.findByRole('heading', { name: 'Платёжный календарь' })).toBeInTheDocument();
    expect(screen.getAllByText('Нет данных').length).toBeGreaterThan(0);
    expect(screen.getByText('Не рассчитывается')).toBeInTheDocument();
    expect(await screen.findByText('Плановый отток выше поступлений')).toBeInTheDocument();
    expect(screen.queryByText(/Возможный кассовый разрыв/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Разобрать планы/ }));
    expect(screen.getByText(/Это не подтверждение кассового разрыва/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Поставщик CRM/ })).toBeInTheDocument();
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
    expect(screen.getByText('Данные о фактических поступлениях и выплатах из 1С не получены.')).toBeInTheDocument();
    expect(screen.getByText(/Демо-данные · пример операций для планирования/)).toBeInTheDocument();
  });
});
