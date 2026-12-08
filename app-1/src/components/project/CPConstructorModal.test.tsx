import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Project } from '@/types/project';
import { catalogPriceApi } from '@/services/catalog-price';
import * as pdf from '@/services/cp-template-renderer';
import * as xlsx from '@/services/cp-xlsx-generator';
import { documentTemplatesApi } from '@/services/document-templates';
import * as downloads from '@/services/docx-generators';
import { legalEntitiesApi } from '@/services/legal-entities';
import { CPConstructorModal } from './CPConstructorModal';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('uses the manually entered total for the selected entity and keeps monthly and line prices separate', async () => {
  const entity = { id: 'entity-1', name: 'Тестовое юрлицо', inn: '' };
  vi.spyOn(legalEntitiesApi, 'list').mockReturnValue([entity]);
  vi.spyOn(legalEntitiesApi, 'load').mockResolvedValue([entity]);
  vi.spyOn(documentTemplatesApi, 'load').mockResolvedValue([]);
  vi.spyOn(catalogPriceApi, 'list').mockResolvedValue([{
    id: 1, code: 'catalog-1', name: 'Монтаж', category: 'price-equipment', unit: 'шт',
    price: 377326, note: '', status: 'published', sort_order: 1, is_monthly: false, cp_saved_at: null,
  }]);
  const renderPdf = vi.spyOn(pdf, 'generateProjectCpByTemplate');
  const renderExcel = vi.spyOn(xlsx, 'generateCPXlsx');
  vi.spyOn(window, 'open').mockReturnValue(null);
  vi.spyOn(downloads, 'downloadBlob').mockImplementation(() => {});
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = vi.fn(() => 'blob:cp-test');
  });
  const onGenerated = vi.fn();
  const onProjectUpdate = vi.fn();

  const initial = {
    id: 1,
    title: 'Проверка расчёта',
    request_number: '1',
    sites: [{ id: 'site-1', address: 'Москва' }],
    sales: {
      payment_type: 'none',
      cp_discount_percent: 1,
      cp_legal_entity_ids: [entity.id],
      cp_entity_pricing: {
        [entity.id]: { legal_entity_id: entity.id, manual_price: 387000, final_price: 387000, version: 1, files: [] },
      },
      cp_versions: [{
        version: 1,
        items: [
          { priceId: '1', siteId: 'site-1', name: 'Монтаж', unit: 'шт', qty: 1, price: 377326, is_monthly: false },
          { siteId: 'site-1', name: 'ТО', unit: 'мес.', qty: 1, price: 250, is_monthly: true },
        ],
      }],
    },
  } as unknown as Project;

  function Fixture() {
    const [project, setProject] = useState(initial);
    return (
      <CPConstructorModal open project={project} onOpenChange={vi.fn()} onGenerated={onGenerated}
        onProjectUpdate={(updates) => {
          onProjectUpdate(updates);
          setProject((current) => ({ ...current, ...updates }));
        }} />
    );
  }

  render(<Fixture />);
  await screen.findByRole('button', { name: 'Изменить «Монтаж»' });
  const manual = screen.getByLabelText('Итоговая цена вручную — разовые (₽)');
  const entityPrice = screen.getByLabelText(`Ручная цена ${entity.name}`);
  fireEvent.change(manual, { target: { value: '50000' } });

  const discounts = screen.getAllByText('Скидка (разово)');
  expect(discounts).toHaveLength(2);
  discounts.forEach((label) => expect(label.parentElement).toHaveTextContent(/-327 326/));
  const finalRows = screen.getAllByText('Итого разово (с учётом скидки)');
  expect(finalRows).toHaveLength(2);
  finalRows.forEach((label) => {
    expect(label.parentElement).toHaveTextContent(/50 000/);
  });
  expect(entityPrice).toBeDisabled();

  fireEvent.change(manual, { target: { value: '' } });
  expect(entityPrice).toBeEnabled();
  expect(entityPrice).toHaveValue(387000);
  expect(screen.getByText('Итого разово (с учётом наценки)').parentElement).toHaveTextContent(/387 000/);

  fireEvent.change(manual, { target: { value: '50000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Сформировать КП' }));
  await waitFor(() => expect(onGenerated).toHaveBeenCalledTimes(2), { timeout: 10000 });
  expect(renderPdf.mock.calls[0].slice(4, 6)).toEqual([50000, 247.5]);
  expect(renderExcel.mock.calls[0].slice(3, 5)).toEqual([50000, 247.5]);
  expect(renderPdf.mock.calls[0][2][0]).toMatchObject({ price: 377326, total: 377326 });
  expect(onProjectUpdate.mock.lastCall?.[0].sales).toMatchObject({
    cp_entity_pricing: { [entity.id]: { final_price: 50000, manual_price: 387000 } },
    cp_versions: [expect.anything(), expect.objectContaining({ total_one_time: 50000 })],
  });
}, 15000);
