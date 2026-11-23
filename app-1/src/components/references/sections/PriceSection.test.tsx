import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  update: vi.fn(),
  saveFromCp: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock('@/services/catalog-price', () => ({
  catalogPriceApi: { list: mocks.list, update: mocks.update, saveFromCp: mocks.saveFromCp },
}));

vi.mock('sonner', () => ({ toast: { success: mocks.success, error: mocks.error } }));

import { PriceSection } from '@/components/references/sections/PriceSection';
import type { CatalogPriceItem } from '@/services/catalog-price';

const cpItem: CatalogPriceItem = {
  id: 12,
  code: 'CP-12',
  name: 'Блок акустического оповещения',
  category: 'price-from-cp',
  unit: 'комплект',
  price: 297500,
  vat_note: 'Срок поставки 40 дней',
  note: 'Срок поставки 40 дней',
  status: 'published',
  sort_order: 1,
  is_monthly: false,
  cp_saved_at: '2026-08-20 10:00:00',
};

const catalogItem: CatalogPriceItem = {
  ...cpItem,
  id: 41,
  code: 'TO-41',
  name: 'Техобслуживание камер',
  category: 'price-maintenance',
  unit: 'мес',
  price: 15000,
  vat_note: '',
  note: '',
  is_monthly: true,
  cp_saved_at: null,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('PriceSection editing', () => {
  it('saves changes of a position added from the CP', async () => {
    mocks.list.mockResolvedValue([cpItem]);
    mocks.update.mockResolvedValue({
      ...cpItem,
      name: 'Блок БАО-3001',
      price: 310000,
      vat_note: 'новая цена',
      note: 'новая цена',
    });

    render(<PriceSection categoryId="price-from-cp" search="" />);

    fireEvent.click(await screen.findByRole('button', { name: /Изменить «Блок акустического оповещения»/ }));
    fireEvent.change(screen.getByLabelText('Наименование'), { target: { value: 'Блок БАО-3001' } });
    fireEvent.change(screen.getByLabelText('Цена, руб.'), { target: { value: '310000' } });
    fireEvent.change(screen.getByLabelText('Примечание'), { target: { value: 'новая цена' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить изменения позиции' }));

    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(12, {
      name: 'Блок БАО-3001',
      unit: 'комплект',
      price: 310000,
      vat_note: 'новая цена',
      is_monthly: false,
    }));
    expect(await screen.findByText('Блок БАО-3001')).toBeInTheDocument();
    expect(mocks.success).toHaveBeenCalledWith('Позиция прайса обновлена');
  });

  it('edits a position of a regular price category too', async () => {
    mocks.list.mockResolvedValue([catalogItem]);
    mocks.update.mockResolvedValue({ ...catalogItem, price: 16500 });

    render(<PriceSection categoryId="price-maintenance" search="" />);

    fireEvent.click(await screen.findByRole('button', { name: /Изменить «Техобслуживание камер»/ }));
    fireEvent.change(screen.getByLabelText('Цена, руб.'), { target: { value: '16500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить изменения позиции' }));

    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(41, {
      name: 'Техобслуживание камер',
      unit: 'мес',
      price: 16500,
      vat_note: '',
      is_monthly: true,
    }));
  });

  it('keeps an empty name from reaching the API', async () => {
    mocks.list.mockResolvedValue([cpItem]);
    render(<PriceSection categoryId="price-from-cp" search="" />);

    fireEvent.click(await screen.findByRole('button', { name: /Изменить «Блок акустического оповещения»/ }));
    fireEvent.change(screen.getByLabelText('Наименование'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить изменения позиции' }));

    expect(mocks.error).toHaveBeenCalledWith('Укажите наименование позиции');
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
