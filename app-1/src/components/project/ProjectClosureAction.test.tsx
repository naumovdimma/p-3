import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Project } from '@/types/project';
import { ProjectClosureAction } from './ProjectClosureAction';

const project = { id: '17' } as Project;

async function openCloseDialog() {
  fireEvent.keyDown(screen.getByRole('button', { name: 'Действия проекта' }), { key: 'Enter', code: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name: /Завершить проект/ }));
}

describe('ProjectClosureAction', () => {
  it('requires an explanation and saves a follow-up date with the closure', async () => {
    const onClose = vi.fn().mockResolvedValue(undefined);
    render(<ProjectClosureAction project={project} userName="Иван Петров" onClose={onClose} />);

    await openCloseDialog();
    fireEvent.click(screen.getByRole('radio', { name: /Работы или договор завершены/ }));
    fireEvent.click(screen.getByRole('radio', { name: /Возможно — связаться позже/ }));
    fireEvent.change(screen.getByLabelText('Когда связаться (необязательно)'), { target: { value: '2027-01-15' } });
    fireEvent.change(screen.getByLabelText('Причина и комментарий'), { target: { value: 'Вернуться после утверждения бюджета' } });
    fireEvent.click(screen.getByRole('button', { name: /Завершить проект/ }));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onClose.mock.calls[0][0]).toBe('17');
    expect(onClose.mock.calls[0][1]).toMatchObject({
      disposition: 'work_completed',
      future_cooperation: 'possible',
      reason: 'Вернуться после утверждения бюджета',
      follow_up_date: '2027-01-15',
      closed_by: 'Иван Петров',
    });
  });

  it('offers archiving when future cooperation is not wanted', async () => {
    const onClose = vi.fn().mockResolvedValue(undefined);
    render(<ProjectClosureAction project={project} onClose={onClose} />);

    await openCloseDialog();
    fireEvent.click(screen.getByRole('radio', { name: /Сделка или договор не состоялись/ }));
    fireEvent.click(screen.getByRole('radio', { name: /Нет — больше не связываться/ }));
    fireEvent.change(screen.getByLabelText('Причина и комментарий'), { target: { value: 'Заказчик отказался от дальнейших работ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Архивировать' }));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onClose.mock.calls[0][1]).toMatchObject({
      disposition: 'deal_not_concluded',
      future_cooperation: 'no',
      reason: 'Заказчик отказался от дальнейших работ',
    });
    expect(onClose.mock.calls[0][1].follow_up_date).toBeUndefined();
  });
});
