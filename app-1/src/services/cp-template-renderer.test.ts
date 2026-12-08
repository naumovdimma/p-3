import { describe, expect, it, vi } from 'vitest';
import { generateProjectCpByTemplate } from './cp-template-renderer';
import type { DocumentTemplateMetadata } from './document-templates';
import type { Project } from '@/types/project';
import * as pskPdf from './psk-systema-cp-pdf-generator';

const project = {
  id: 1,
  request_number: '42',
  title: 'Тестовый объект',
  client_name: 'ООО Заказчик',
  address: 'г. Москва',
  sites: [{ id: 'site-1', address: 'г. Москва, ул. Тестовая, 1' }],
  sales: { questionnaire_data: { full_name: 'ООО Заказчик', object_address: 'г. Москва, ул. Тестовая, 1' } },
} as unknown as Project;

const r3Template = {
  id: 'tpl-r3',
  name: 'Коммерческое предложение — Р-3 ГРУП',
  type: 'cp',
  template_key: 'cp_r3',
} as DocumentTemplateMetadata;

/** Shape produced by enrichLines() for catalog, edited and own positions. */
function line(overrides: Record<string, unknown>) {
  return {
    key: 'line-1',
    priceId: '1',
    siteId: 'site-1',
    name: 'РСПИ',
    unit: 'комплект',
    price: 100,
    qty: 1,
    isMonthly: false,
    item: { name: 'РСПИ', unit: 'комплект', price: 100 },
    total: 100,
    ...overrides,
  };
}

describe('generateProjectCpByTemplate', () => {
  it('renders a proposal with an edited and a manually added position', () => {
    const oneTime = [
      line({ name: 'РСПИ с доработкой', price: 300000, qty: 2, total: 600000, item: { name: 'РСПИ с доработкой', unit: 'комплект', price: 300000 } }),
      line({
        key: 'line-2',
        priceId: null,
        name: 'Авторская позиция',
        unit: 'услуга',
        price: 7777,
        item: { name: 'Авторская позиция', unit: 'услуга', price: 7777 },
        total: 7777,
      }),
    ];

    const blob = generateProjectCpByTemplate(r3Template, project, oneTime, [], 607777, 0);
    expect(blob.type).toBe('application/pdf');
    expect(blob.size).toBeGreaterThan(5000);
  });

  it('passes unchanged line prices and the discount to the PSK PDF template', () => {
    const render = vi.spyOn(pskPdf, 'generatePskSystemaCpPdf');
    try {
      const template = { ...r3Template, template_key: 'cp_psk_systema' };
      generateProjectCpByTemplate(
        template, project, [line({ qty: 2, total: 200 })], [line({ total: 60 })], 125, 60,
      );
      const [data] = render.mock.calls[0];
      expect(data.lines.map(({ quantity, price }) => quantity * price)).toEqual([200, 60]);
      expect(data.totalRows).toEqual([
        { label: 'Сумма позиций (разово)', amount: 200, isFinal: false },
        { label: 'Скидка (разово)', amount: -75, isFinal: false },
        { label: 'Итого разово (с учётом скидки)', amount: 125, isFinal: true },
        { label: 'Итого ежемесячно', amount: 60, isFinal: true },
      ]);
    } finally {
      render.mockRestore();
    }
  });
});
