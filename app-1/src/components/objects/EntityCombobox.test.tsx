import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { EntityCombobox, type ComboboxOption } from './EntityCombobox';

const OPTIONS: ComboboxOption[] = [
  { id: 'customer-1', label: 'ООО «Ромашка»', description: 'Заказчик', inn: '7701234567' },
  { id: 'contact-1', label: 'Петров Пётр', description: 'Контактное лицо', phone: '+7 900 000-00-00' },
];

function Harness({ onCreate }: { onCreate?: (query: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <div data-testid="clipping-container" style={{ maxHeight: 40, overflow: 'hidden' }}>
      <EntityCombobox
        value={value}
        onChange={setValue}
        options={OPTIONS}
        onCreate={onCreate}
        createLabel="Создать заказчика"
      />
    </div>
  );
}

describe('EntityCombobox', () => {
  beforeAll(() => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
  });

  afterAll(() => vi.unstubAllGlobals());

  it('renders the options outside a clipped container and selects by mouse', async () => {
    render(<Harness />);
    const input = screen.getByRole('combobox');

    fireEvent.click(input);
    const listbox = await screen.findByRole('listbox');

    expect(screen.getByTestId('clipping-container').contains(listbox)).toBe(false);
    expect(document.body.contains(listbox)).toBe(true);

    fireEvent.click(screen.getByRole('option', { name: /Ромашка/ }));
    expect(input).toHaveValue('ООО «Ромашка»');
  });

  it('keeps the options available above an open modal', async () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Новый объект</DialogTitle>
          <Harness />
        </DialogContent>
      </Dialog>,
    );
    const input = screen.getByRole('combobox');

    fireEvent.click(input);
    const listbox = await screen.findByRole('listbox');

    expect(screen.getByRole('dialog').contains(listbox)).toBe(false);
    expect(listbox).toBeVisible();

    fireEvent.click(screen.getByRole('option', { name: /Ромашка/ }));
    expect(input).toHaveValue('ООО «Ромашка»');
  });

  it('does not pass wheel scrolling to the modal scroll lock', async () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Новый объект</DialogTitle>
          <Harness />
        </DialogContent>
      </Dialog>,
    );
    const input = screen.getByRole('combobox');
    fireEvent.click(input);
    const listbox = await screen.findByRole('listbox');
    const documentWheel = vi.fn();
    document.addEventListener('wheel', documentWheel);

    fireEvent.wheel(listbox, { deltaY: 120 });

    document.removeEventListener('wheel', documentWheel);
    expect(documentWheel).not.toHaveBeenCalled();
  });

  it('filters options and selects a match with the keyboard', async () => {
    render(<Harness />);
    const input = screen.getByRole('combobox');

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'петров' } });
    expect(await screen.findByRole('option', { name: /Петров/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Ромашка/ })).not.toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input).toHaveValue('Петров Пётр');
  });

  it('shows the empty state and creates only by explicit action', async () => {
    const onCreate = vi.fn();
    render(<Harness onCreate={onCreate} />);
    const input = screen.getByRole('combobox');

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'Новый заказчик' } });

    expect(await screen.findByText('Совпадений не найдено')).toBeInTheDocument();
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Создать заказчика: «Новый заказчик»/ }));
    expect(onCreate).toHaveBeenCalledWith('Новый заказчик');
  });
});
