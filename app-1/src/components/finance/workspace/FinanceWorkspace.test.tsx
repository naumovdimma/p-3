import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FinanceWorkspace } from './FinanceWorkspace';

vi.mock('@/services/monthly-projects', () => ({
  monthlyApi: { list: () => [], refresh: () => Promise.resolve([]) },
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
  });

  it('shows separate demo-mode finance tabs and defaults to payments', () => {
    render(<FinanceWorkspace />);

    expect(screen.getByRole('heading', { name: 'Финансы' })).toBeInTheDocument();
    expect(screen.getByText(/Демонстрационные данные/)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Платежи/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Реестр платежей')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Договоры и закрытия/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Документы/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Финансы проектов/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Планирование/ })).toBeInTheDocument();
  });

  it('filters overdue receivables and creates a local-only planned payment', async () => {
    render(<FinanceWorkspace />);
    fireEvent.click(screen.getByRole('button', { name: /Просроченные/ }));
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

  it('renders the CRM service list, document register, and project finance tabs', async () => {
    render(<FinanceWorkspace />);

    const activateTab = async (label: RegExp) => {
      const tab = screen.getByRole('tab', { name: label });
      fireEvent.mouseDown(tab, { button: 0 });
      await waitFor(() => expect(tab).toHaveAttribute('aria-selected', 'true'));
    };

    await activateTab(/Договоры и закрытия/);
    expect(screen.getByRole('heading', { name: /Ежемесячные услуги CRM/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Демонстрационные договоры и закрытия/ })).toBeInTheDocument();

    await activateTab(/Документы/);
    expect(screen.getByRole('heading', { name: /Реестр бухгалтерских документов/ })).toBeInTheDocument();

    await activateTab(/Финансы проектов/);
    expect(screen.getByRole('heading', { name: /Денежные потоки по проектам/ })).toBeInTheDocument();
  });

  it('shows per-contract outcomes after a demo closing batch', async () => {
    render(<FinanceWorkspace />);
    const closingTab = screen.getByRole('tab', { name: /Договоры и закрытия/ });
    fireEvent.mouseDown(closingTab, { button: 0 });
    await waitFor(() => expect(closingTab).toHaveAttribute('aria-selected', 'true'));

    fireEvent.click(screen.getByRole('button', { name: /Смоделировать закрытия/ }));
    expect(screen.getByRole('heading', { name: 'Демонстрация пакетного закрытия' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Смоделировать пакет' }));
    expect(await screen.findByText('Результаты демо-пакета')).toBeInTheDocument();
    expect(screen.getByText(/документ не передан в 1С/)).toBeInTheDocument();
  });

  it('opens the planning tab and shows the sample cash-gap risk', async () => {
    render(<FinanceWorkspace />);
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Планирование/ }), { button: 0 });
    await waitFor(() => expect(screen.getByRole('tab', { name: /Планирование/ })).toHaveAttribute('aria-selected', 'true'));
    expect(await screen.findByRole('heading', { name: 'Платёжный календарь' })).toBeInTheDocument();
    expect(screen.getByText(/Возможный кассовый разрыв/)).toBeInTheDocument();
    expect(screen.getByText(/Налоговый платёж/)).toBeInTheDocument();
  });
});
