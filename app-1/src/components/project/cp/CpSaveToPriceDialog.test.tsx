import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CpSaveToPriceDialog } from '@/components/project/cp/CpSaveToPriceDialog';
import type { CpLine } from '@/lib/cp-constructor';

const line: CpLine = {
  key: 'line-1',
  priceId: '7',
  siteId: 'site-1',
  name: 'Комплект Блока акустического оповещения БАО-3001',
  unit: 'комплект',
  price: 297500,
  qty: 1,
  isMonthly: false,
};

const source = { name: 'Комплект Блока акустического оповещения БАО-300', unit: 'комплект', price: 297500 };

function renderDialog(overrides: { line?: CpLine | null } = {}) {
  const onChoose = vi.fn();
  render(
    <CpSaveToPriceDialog
      line={overrides.line === undefined ? line : overrides.line}
      source={source}
      saving={false}
      onOpenChange={vi.fn()}
      onChoose={onChoose}
      formatPrice={(value) => `${value} ₽`}
    />,
  );
  return onChoose;
}

describe('CpSaveToPriceDialog note', () => {
  it('sends the typed note when a new price position is created', () => {
    const onChoose = renderDialog();
    fireEvent.change(screen.getByLabelText('Примечание'), {
      target: { value: '  Цена действует при заказе от 5 камер  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Создать новую/ }));

    expect(onChoose).toHaveBeenCalledWith('create', 'Цена действует при заказе от 5 камер');
  });

  it('does not send the note when an existing position is updated', () => {
    const onChoose = renderDialog();
    fireEvent.change(screen.getByLabelText('Примечание'), { target: { value: 'не сохранять' } });
    fireEvent.click(screen.getByRole('button', { name: /Обновить существующую/ }));

    expect(onChoose).toHaveBeenCalledWith('update');
  });

  it('starts each line with an empty note', () => {
    const onChoose = vi.fn();
    const view = render(
      <CpSaveToPriceDialog
        line={line}
        source={source}
        saving={false}
        onOpenChange={vi.fn()}
        onChoose={onChoose}
        formatPrice={(value) => `${value} ₽`}
      />,
    );
    fireEvent.change(screen.getByLabelText('Примечание'), { target: { value: 'черновик' } });

    view.rerender(
      <CpSaveToPriceDialog
        line={{ ...line, key: 'line-2' }}
        source={source}
        saving={false}
        onOpenChange={vi.fn()}
        onChoose={onChoose}
        formatPrice={(value) => `${value} ₽`}
      />,
    );

    expect((screen.getByLabelText('Примечание') as HTMLTextAreaElement).value).toBe('');
  });
});
