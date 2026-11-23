import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CpLinesTable } from '@/components/project/cp/CpLinesTable';
import type { CpLine, CpScope } from '@/lib/cp-constructor';

const scopes: CpScope[] = [{ id: 'site-1', label: 'Офис на Ленина' }];

const lines: CpLine[] = [
  {
    key: 'line-1',
    priceId: null,
    siteId: 'site-1',
    name: 'Монтаж камеры',
    unit: 'шт',
    price: 5000,
    qty: 2,
    isMonthly: false,
  },
];

const noop = vi.fn();

function renderEditor() {
  render(
    <CpLinesTable
      lines={lines}
      catalog={[]}
      scopes={scopes}
      focusKey="line-1"
      onFocusHandled={noop}
      savingKey={null}
      onQtyChange={noop}
      onRemove={noop}
      onUpdate={noop}
      onSaveToPrice={noop}
      onAddManual={noop}
      formatPrice={(value) => `${value} ₽`}
    />,
  );
}

describe('CpLinesTable editor layout', () => {
  it('keeps the four value fields on one table row', () => {
    renderEditor();
    const name = screen.getByLabelText('Наименование');
    const qty = screen.getByLabelText('Кол-во');
    const price = screen.getByLabelText('Цена за единицу, ₽');
    const total = screen.getByLabelText('Сумма, ₽');

    const row = name.closest('tr');
    expect(row).not.toBeNull();
    expect(qty.closest('tr')).toBe(row);
    expect(price.closest('tr')).toBe(row);
    expect(total.closest('tr')).toBe(row);
    expect(screen.getByRole('columnheader', { name: 'Цена' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Сумма' })).toBeInTheDocument();
  });

  it('puts the unit and the monthly switch on the full-width row below', () => {
    renderEditor();
    const nameRow = screen.getByLabelText('Наименование').closest('tr');
    const unit = screen.getByLabelText('Ед. изм.');
    const monthlySwitch = screen.getByRole('switch');

    expect(unit.closest('tr')).not.toBe(nameRow);
    expect(monthlySwitch.closest('tr')).toBe(unit.closest('tr'));

    const detailCell = unit.closest('td');
    expect(detailCell).toHaveAttribute('colspan', '5');
    expect(detailCell).toContainElement(monthlySwitch);
    expect(detailCell).toHaveTextContent('Сумма = количество × цена.');
  });

  it('recalculates the sum while the price is typed', () => {
    renderEditor();
    const price = screen.getByLabelText('Цена за единицу, ₽') as HTMLInputElement;
    fireEvent.change(price, { target: { value: '700' } });

    const total = screen.getByLabelText('Сумма, ₽') as HTMLInputElement;
    expect(total.value).toBe('1400');
  });

  it('recalculates the unit price when the sum is typed', () => {
    renderEditor();
    const total = screen.getByLabelText('Сумма, ₽') as HTMLInputElement;
    fireEvent.change(total, { target: { value: '900' } });

    const price = screen.getByLabelText('Цена за единицу, ₽') as HTMLInputElement;
    expect(price.value).toBe('450');
  });
});
