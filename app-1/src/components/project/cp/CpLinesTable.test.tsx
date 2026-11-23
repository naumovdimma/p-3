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
      sectionTitles={{}}
      onRenameSection={noop}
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

const sectionLines: CpLine[] = [
  { ...lines[0], key: 'line-other', name: 'Монтаж камеры', section: 'other' },
  { ...lines[0], key: 'line-rso', name: 'Сопряжение', section: 'rso' },
  { ...lines[0], key: 'line-rso-2', name: 'Проектирование', section: 'rso' },
];

function renderSections(onRenameSection = noop) {
  render(
    <CpLinesTable
      lines={sectionLines}
      catalog={[]}
      scopes={scopes}
      focusKey={null}
      onFocusHandled={noop}
      savingKey={null}
      onQtyChange={noop}
      onRemove={noop}
      onUpdate={noop}
      onSaveToPrice={noop}
      onAddManual={noop}
      sectionTitles={{}}
      onRenameSection={onRenameSection}
      formatPrice={(value) => `${value} ₽`}
    />,
  );
}

describe('CpLinesTable section blocks', () => {
  it('groups positions into blocks in the fixed order and hides empty blocks', () => {
    renderSections();

    const rso = screen.getByText('Сопряжение ОСО с РСО');
    const other = screen.getByText('Прочие работы и оборудование');
    expect(rso.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText('Техническое обслуживание')).not.toBeInTheDocument();
  });

  it('renames a block for the current proposal', () => {
    const onRenameSection = vi.fn();
    renderSections(onRenameSection);

    fireEvent.click(screen.getByRole('button', { name: 'Переименовать раздел «Сопряжение ОСО с РСО»' }));
    const input = screen.getByLabelText('Заголовок раздела КП') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Сопряжение с РСО' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onRenameSection).toHaveBeenCalledWith('rso', 'Сопряжение с РСО');
  });
});
