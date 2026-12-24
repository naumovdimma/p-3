import { expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CycleVisits } from './CycleVisits';

it('opens a read-only visit with the original attachment, explicit negative checks and no private notes', () => {
  render(<CycleVisits address="Северная, 14" visits={[{
    id: '158', visit_date: '2026-02-14', object_id: '1', engineer_name: 'Тестовый инженер',
    status: 'submitted', last_changed_fields: [],
    data: { to_apu_signal: false, note_for_self: 'Личная пометка', to_apu_comment: 'Повторный выезд' },
    files: [{ id: '2', category: 'journal_photo', path: '/test/original.jpg', original_name: 'Журнал.jpg' }],
  }]} />);
  expect(screen.getByText('Повторный выезд')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Открыть анкету монтажника/ }));
  expect(screen.getByText('Нет')).toBeInTheDocument();
  expect(screen.queryByText('Личная пометка')).toBeNull();
  expect(screen.getByRole('link', { name: /Журнал.jpg/ })).toHaveAttribute('href', '/test/original.jpg');
  expect(screen.queryByRole('button', { name: /Удалить/ })).toBeNull();
});
