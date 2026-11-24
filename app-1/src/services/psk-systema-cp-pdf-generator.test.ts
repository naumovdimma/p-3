import { describe, expect, it } from 'vitest';
import { generatePskSystemaCpPdf } from './psk-systema-cp-pdf-generator';
import { PSK_SYSTEMA_LOGO_JPG, PSK_SYSTEMA_SIGNATURE_STAMP_JPG } from './assets/psk-systema-cp-brand';

const sampleData = {
  outgoingNumber: '42',
  date: '01.02.2026',
  incomingNumber: '7',
  incomingDate: '31.01.2026',
  addresses: 'г. Москва, ул. Тестовая, д. 1',
  section: 'Разработка ПСД',
  validityMonths: 3,
  lines: [{
    address: 'г. Москва, ул. Тестовая, д. 1',
    name: 'Монтаж оборудования',
    term: '40 р.дн.',
    quantity: 2,
    unit: 'комплект',
    price: 120000,
  }],
};

function readBlob(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

describe('generatePskSystemaCpPdf', () => {
  it('embeds the source logo and signature/stamp JPEGs in the generated PDF', async () => {
    const pdf = generatePskSystemaCpPdf(sampleData);
    const bytes = await readBlob(pdf);
    const source = new TextDecoder('latin1').decode(bytes);

    expect(pdf.type).toBe('application/pdf');
    expect(source.match(/\/Subtype \/Image/g)?.length).toBeGreaterThanOrEqual(2);
    expect(source.match(/\/Filter \/DCTDecode/g)?.length).toBeGreaterThanOrEqual(2);
    expect(source).toContain('/Width 486');
    expect(source).toContain('/Height 156');
    expect(source).toContain('/Width 221');
    expect(source).toContain('/Height 175');
    expect(PSK_SYSTEMA_LOGO_JPG).toMatch(/^data:image\/jpeg;base64,/);
    expect(PSK_SYSTEMA_SIGNATURE_STAMP_JPG).toMatch(/^data:image\/jpeg;base64,/);
  });
});

describe('generatePskSystemaCpPdf recipient block', () => {
  it('adds the customer and contact person lines to the page', async () => {
    const withoutRecipient = await readBlob(generatePskSystemaCpPdf(sampleData));
    const withRecipient = await readBlob(generatePskSystemaCpPdf({
      ...sampleData,
      recipient: {
        organization: 'ООО «Ромашка»',
        contactName: 'Иванов Иван',
        contactPosition: 'Директор',
        contactPhone: '+7 900 111-11-11',
        contactEmail: 'ivan@romashka.ru',
      },
    }));

    // Тот же документ с блоком получателя содержит больше отрисованного текста.
    expect(withRecipient.byteLength).toBeGreaterThan(withoutRecipient.byteLength);
  });
});
