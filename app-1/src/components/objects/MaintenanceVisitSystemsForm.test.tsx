import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MaintenanceVisitData } from '@/types/maintenance-visit';
import { MaintenanceVisitSystemsForm } from './MaintenanceVisitSystemsForm';

function FormHarness({ onUpload = vi.fn() }: { onUpload?: ReturnType<typeof vi.fn> }) {
  const [data, setData] = useState<MaintenanceVisitData>({});
  return (
    <MaintenanceVisitSystemsForm
      data={data}
      changedFields={[]}
      files={[]}
      onUpdate={(key, value) => setData(previous => ({ ...previous, [key]: value }))}
      onUpload={onUpload}
    />
  );
}

describe('MaintenanceVisitSystemsForm conditional fields', () => {
  it('shows the APУ channel details only after its checkbox is selected', () => {
    render(<FormHarness />);
    expect(screen.queryByPlaceholderText('Введите IP-адрес')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Основной канал' }));
    expect(screen.getByPlaceholderText('Введите IP-адрес')).toBeInTheDocument();
    expect(screen.getByText('Чей канал')).toBeInTheDocument();
  });

  it('uses the channel-owner prompt only as a placeholder, not as a selectable option', () => {
    render(<FormHarness />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Основной канал' }));
    fireEvent.click(screen.getByText('Выберите владельца канала'));

    expect(screen.queryByRole('option', { name: 'Выберите владельца канала' })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Дисайдер' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Телесмарт' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Другое' })).toBeInTheDocument();
  });

  it('hides the signal comment when the signal checkbox is selected', () => {
    render(<FormHarness />);
    expect(screen.getByText('Комментарий к прохождению сигнала')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Прохождение сигнала' }));
    expect(screen.queryByText('Комментарий к прохождению сигнала')).not.toBeInTheDocument();
  });

  it('shows the РСПИ file upload only after the activation checkbox is selected', () => {
    render(<FormHarness />);
    expect(screen.queryByText('Файл сработки')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Сработка' }));
    expect(screen.getByText('Файл сработки')).toBeInTheDocument();
  });

  it('automatically fills both personal-account values when the account is unavailable', () => {
    render(<FormHarness />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Не работает ЛК' }));

    expect(screen.getByRole('textbox', { name: 'Проверка логов' })).toHaveValue('Не работает ЛК');
    expect(screen.getByRole('textbox', { name: 'Секунды логов' })).toHaveValue('Не работает ЛК');
  });
});
