import { describe, expect, it, vi } from 'vitest';
import { R3_MARGIN, drawR3Header } from './r3-cp-layout';

function fakeDoc(pageWidth = 210) {
  return {
    internal: { pageSize: { getWidth: () => pageWidth } },
    addImage: vi.fn(),
    getTextWidth: (text: string) => text.length * 2,
    setDrawColor: vi.fn(),
    setLineWidth: vi.fn(),
    line: vi.fn(),
    setFont: vi.fn(),
    setTextColor: vi.fn(),
    setFontSize: vi.fn(),
    splitTextToSize: (text: string) => [text],
    text: vi.fn(),
  } as unknown as Parameters<typeof drawR3Header>[0];
}

type TextCall = [string, number, number, { align?: string }?];

describe('drawR3Header', () => {
  it('prints the customer block in the top right corner', () => {
    const doc = fakeDoc();
    drawR3Header(doc, {
      docNumber: '42',
      intro: 'Вступление',
      customerLines: ['Заказчик: ООО «Ромашка»', 'Контактное лицо: Иванов Иван'],
    });

    const calls = vi.mocked(doc.text).mock.calls as unknown as TextCall[];
    const customerCalls = calls.filter((call) => call[3]?.align === 'right');

    expect(customerCalls.map((call) => call[0])).toEqual([
      'Заказчик: ООО «Ромашка»',
      'Контактное лицо: Иванов Иван',
    ]);
    customerCalls.forEach((call) => {
      expect(call[1]).toBe(210 - R3_MARGIN);
      expect(call[2]).toBeGreaterThanOrEqual(18);
      expect(call[2]).toBeLessThanOrEqual(30);
    });
  });

  it('does not print a customer block when there are no lines', () => {
    const doc = fakeDoc();
    drawR3Header(doc, { docNumber: '42', intro: 'Вступление' });

    const calls = vi.mocked(doc.text).mock.calls as unknown as TextCall[];
    expect(calls.filter((call) => call[3]?.align === 'right')).toHaveLength(0);
  });
});
