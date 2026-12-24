import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentsTab } from './DocumentsTab';
import { FinanceWorkspace } from './FinanceWorkspace';

const monthlyTestData = vi.hoisted(() => ({ projects: [] as Record<string, unknown>[] }));
const financePlanTestData = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[] }));
const crmProjectTestData = vi.hoisted(() => ({ projects: [] as Record<string, unknown>[], fail: false }));

vi.mock('@/services/monthly-projects', () => ({
  monthlyApi: { list: () => monthlyTestData.projects, refresh: () => Promise.resolve(monthlyTestData.projects) },
  subscribeMonthly: () => () => undefined,
}));

vi.mock('@/services/api', () => ({
  projectsApi: { getAll: () => crmProjectTestData.fail ? Promise.reject(new Error('CRM unavailable')) : Promise.resolve(crmProjectTestData.projects) },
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

// Flush the initial contract and payment requests before interacting with the tabs.
async function renderWorkspace() {
  await act(async () => { render(<FinanceWorkspace />); });
}

describe('FinanceWorkspace', () => {
  beforeAll(() => {
    // The sample invoices, contracts and completed payments belong to October 2026.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 22, 12));
    // jsdom has no layout engine. Give the planning chart a real drawing area.
    vi.stubGlobal('ResizeObserver', class {
      constructor(private callback: ResizeObserverCallback) {}
      observe(target: Element) {
        const contentRect = { ...target.getBoundingClientRect(), width: 800, height: 320 };
        this.callback([{ target, contentRect } as ResizeObserverEntry], this);
      }
      unobserve() {}
      disconnect() {}
    });
  });

  afterAll(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    monthlyTestData.projects = [];
    financePlanTestData.rows = [];
    crmProjectTestData.projects = [];
    crmProjectTestData.fail = false;
  });

  it('shows the compact finance workspace and defaults to payments', async () => {
    await renderWorkspace();

    // Section titles are rendered by the shared top app header, not repeated in page content.
    expect(screen.queryByRole('heading', { name: 'Финансы' })).not.toBeInTheDocument();
    expect(screen.getByText('Демо-режим')).toBeInTheDocument();
    expect(screen.getByText('1С не подключена')).toBeInTheDocument();
    expect(screen.getByText('Контроль закрытий, оплат, документов и финансовых рисков')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Сводка финансового контроля' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Платежи/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: /Фактические операции/ })).toBeInTheDocument();
    expect(screen.getAllByText('Демо-режим')).toHaveLength(1);
    expect(screen.getByRole('tab', { name: /Договоры и закрытия/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Документы/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Финансы проектов/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Планирование/ })).toBeInTheDocument();
  });

  it('keeps the plan form available in a month without accounting examples', async () => {
    const original = new Date();
    try {
      vi.setSystemTime(new Date(2027, 0, 1, 0, 15));
      await renderWorkspace();
      expect(await screen.findByText('Плановых операций пока нет')).toBeInTheDocument();
      expect(screen.getByText('Фактических операций за период нет')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Добавить плановый платёж' }));
      expect(screen.getByLabelText('Плановая дата')).toHaveValue('2027-01-01');
    } finally {
      vi.setSystemTime(original);
    }
  });

  it('keeps completed 1C transactions in the factual register', async () => {
    await renderWorkspace();
    expect(screen.getByRole('heading', { name: /Фактические операции/ })).toBeInTheDocument();
    const accountingTable = screen.getAllByRole('table')[0];
    expect(accountingTable).toHaveTextContent('ООО «ЛогистикПро»');
    expect(accountingTable).toHaveTextContent('Оплачен');
    expect(accountingTable).not.toHaveTextContent('ООО «Альфа-Строй»');
  });

  it('shows the management metrics and attention shortcuts for the selected period', async () => {
    await renderWorkspace();
    const summary = screen.getByRole('region', { name: 'Сводка финансового контроля' });

    expect(within(summary).getByText('Договоров в контроле')).toBeInTheDocument();
    expect(within(summary).getByText('Ожидают документов')).toBeInTheDocument();
    expect(within(summary).getByText('Просрочено оплат')).toBeInTheDocument();
    expect(within(summary).getByText('Предстоящие выплаты')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Требует внимания' })).toBeInTheDocument();
    expect(summary).not.toHaveTextContent('Нет данных');
  });

  it('opens the closing register with its documents filter from the summary', async () => {
    await renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: /Ожидают документов/ }));
    await waitFor(() => expect(screen.getByRole('tab', { name: /Договоры и закрытия/ })).toHaveAttribute('aria-selected', 'true'));
    const filters = screen.getAllByRole('group', { name: 'Быстрые фильтры' });
    expect(within(filters[0]).getByRole('button', { name: 'Ожидают документов' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('uses saved CRM expense plans for the upcoming payout metric', async () => {
    const today = new Date();
    financePlanTestData.rows = [{
      id: 'summary-plan-1', direction: 'expense', counterparty: 'Поставщик CRM', purpose: 'Оборудование',
      projectName: 'Проект CRM', contractNo: 'Д-1', amount: 12345,
      plannedDate: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`,
      status: 'planned', source: 'CRM',
    }];
    await renderWorkspace();
    const summary = screen.getByRole('region', { name: 'Сводка финансового контроля' });

    expect(await within(summary).findByText('1 · план CRM')).toBeInTheDocument();
    expect(summary).toHaveTextContent('12 345');
  });

  it('uses demo documents when the source returns an empty list', () => {
    render(<DocumentsTab period={{ mode: 'month', start: '2026-10-01', end: '2026-10-31' }} documents={[]} />);

    expect(screen.getByRole('heading', { name: /^Документы/ })).toBeInTheDocument();
    expect(screen.getByRole('table')).toHaveTextContent('1042');
    expect(screen.getByRole('table')).toHaveTextContent('Не принят');
    expect(screen.getByRole('table')).toHaveTextContent('Файл недоступен');
  });

  it('creates, edits, and cancels a CRM plan separately from demo examples', async () => {
    await renderWorkspace();
    fireEvent.click(await screen.findByRole('button', { name: 'Добавить плановый платёж' }));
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

    await renderWorkspace();
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Договоры и закрытия/ }), { button: 0 });

    expect((await screen.findAllByText(/ООО «Тест CRM»/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Ежемесячное обслуживание').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Нет данных').length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText('Расчётный месяц'), { target: { value: '2026-12' } });
    expect(await screen.findByRole('button', { name: /Договоров в контроле 1 .*CRM: 1 · демо: 0/ })).toBeVisible();
    expect(screen.getByRole('heading', { name: /Контроль закрытий.*1$/ })).toBeVisible();
  });

  it('renders the CRM service list, document register, and project finance tabs', async () => {
    crmProjectTestData.projects = [{
      id: 'crm-project-1', request_number: 'PRJ-001', title: 'Существующий проект CRM',
      client_name: 'ООО «Клиент CRM»',
    }];
    await renderWorkspace();

    const activateTab = async (label: RegExp) => {
      const tab = screen.getByRole('tab', { name: label });
      fireEvent.mouseDown(tab, { button: 0 });
      await waitFor(() => expect(tab).toHaveAttribute('aria-selected', 'true'));
    };

    await activateTab(/Договоры и закрытия/);
    expect(screen.getByRole('heading', { name: /Контроль закрытий/ })).toBeInTheDocument();
    expect(screen.getAllByText(/ООО «Альфа-Строй»/).length).toBeGreaterThan(0);

    await activateTab(/Документы/);
    expect(screen.getByRole('heading', { name: /^Документы/ })).toBeInTheDocument();

    await activateTab(/Финансы проектов/);
    expect(screen.getByRole('columnheader', { name: 'Проект' })).toBeInTheDocument();
    expect(screen.queryByText('Существующий проект CRM')).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('group', { name: 'Быстрые фильтры' })).getByRole('button', { name: 'Все' }));
    expect(screen.getAllByText('Существующий проект CRM').length).toBeGreaterThan(0);
  });

  it('keeps demo project rows visible when the CRM project list fails', async () => {
    crmProjectTestData.fail = true;
    await renderWorkspace();
    const projectsTab = screen.getByRole('tab', { name: /Финансы проектов/ });
    fireEvent.mouseDown(projectsTab, { button: 0 });
    await waitFor(() => expect(projectsTab).toHaveAttribute('aria-selected', 'true'));

    expect(await screen.findByText('Список проектов CRM временно недоступен')).toBeInTheDocument();
    expect(screen.getByRole('table')).toHaveTextContent('БЦ «Полярная 42»');
  });

  it('shows simulated 1C documents in the main document register', async () => {
    await renderWorkspace();
    const documentsTab = screen.getByRole('tab', { name: /Документы/ });
    fireEvent.mouseDown(documentsTab, { button: 0 });
    await waitFor(() => expect(documentsTab).toHaveAttribute('aria-selected', 'true'));
    expect(screen.getByRole('heading', { name: /^Документы/ })).toBeInTheDocument();
    expect(screen.getAllByText(/1042/).length).toBeGreaterThan(0);
    expect(screen.getByRole('table')).toHaveTextContent('1042');
  });

  it('does not offer accounting-close actions and marks 1C data as unavailable', async () => {
    await renderWorkspace();
    const closingTab = screen.getByRole('tab', { name: /Договоры и закрытия/ });
    fireEvent.mouseDown(closingTab, { button: 0 });
    await waitFor(() => expect(closingTab).toHaveAttribute('aria-selected', 'true'));

    expect(screen.queryByRole('button', { name: /Сформировать закрытия/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /Выбрать все доступные договоры/ })).not.toBeInTheDocument();
    expect(screen.getAllByText('Документы получены').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/ТО-2026\/014/).length).toBeGreaterThan(0);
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
    await renderWorkspace();
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Планирование/ }), { button: 0 });
    await waitFor(() => expect(screen.getByRole('tab', { name: /Планирование/ })).toHaveAttribute('aria-selected', 'true'));
    expect(await screen.findByRole('heading', { name: 'Платёжный календарь' })).toBeInTheDocument();
    expect(screen.getAllByText('Не задан').length).toBeGreaterThan(0);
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
    await renderWorkspace();
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Планирование/ }), { button: 0 });

    expect(await screen.findByText('Плановый клиент CRM')).toBeInTheDocument();
    expect(screen.getByText('Прогноз на основе доступных данных · не банковский остаток')).toBeInTheDocument();
    expect(screen.getAllByText('План CRM').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Прогноз').length).toBeGreaterThan(0);
  });

  it('fills planning totals and the movement chart with labeled demo values when CRM plans are empty', async () => {
    await renderWorkspace();
    const planningTab = screen.getByRole('tab', { name: /Планирование/ });
    fireEvent.mouseDown(planningTab, { button: 0 });
    await waitFor(() => expect(planningTab).toHaveAttribute('aria-selected', 'true'));

    expect(await screen.findByText('Начальный остаток · сценарий')).toBeInTheDocument();
    expect(screen.getByText('Расчётный остаток · оценка')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Аналитика движения' })).toBeInTheDocument();
    expect(screen.getByText('Сценарная оценка не заменяет фактический остаток.')).toBeInTheDocument();
  });
});
