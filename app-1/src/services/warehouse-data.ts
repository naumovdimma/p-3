import type { Product, ProductReserve, StockMovement, SerialNumber, Supplier, PurchaseInvoice, PurchaseRequest } from '@/types/warehouse';

export const mockProducts: Product[] = [
  { id: '1', name: 'Извещатель ИП 212-141', category: 'АПС', sku: 'APS-212-141', totalQuantity: 120, reserved: 35, available: 85, avgPrice: 450, minStock: 20, status: 'В наличии', description: 'Дымовой оптико-электронный извещатель для систем АПС.' },
  { id: '2', name: 'Камера DS-2CD2143G2-I', category: 'Видео', sku: 'VID-2143-G2I', totalQuantity: 8, reserved: 6, available: 2, avgPrice: 12500, minStock: 5, status: 'Мало', description: 'IP-камера 4 Мп с ИК-подсветкой до 30 м.' },
  { id: '3', name: 'Считыватель Matrix-II EH', category: 'СКУД', sku: 'SKUD-M2-EH', totalQuantity: 0, reserved: 0, available: 0, avgPrice: 3200, minStock: 10, status: 'Нет на складе', description: 'Считыватель Em-Marine / HID ProxCard II.' },
  { id: '4', name: 'Кабель КПСнг(А)-FRLS 2×0.75', category: 'Кабель', sku: 'CBL-KPSN-075', totalQuantity: 5000, reserved: 1200, available: 3800, avgPrice: 28, minStock: 500, status: 'В наличии', description: 'Огнестойкий кабель для систем пожарной сигнализации.' },
  { id: '5', name: 'Блок питания РИП-12-3/17', category: 'АПС', sku: 'APS-RIP-1217', totalQuantity: 14, reserved: 10, available: 4, avgPrice: 2800, minStock: 5, status: 'Мало', description: 'Резервированный источник питания 12В 3А.' },
  { id: '6', name: 'Видеорегистратор DS-7608NI-K2', category: 'Видео', sku: 'VID-7608-K2', totalQuantity: 3, reserved: 3, available: 0, avgPrice: 28000, minStock: 2, status: 'Мало', description: '8-канальный NVR.' },
  { id: '7', name: 'Замок электромагнитный ML-180A', category: 'СКУД', sku: 'SKUD-ML180A', totalQuantity: 25, reserved: 5, available: 20, avgPrice: 1800, minStock: 8, status: 'В наличии', description: 'Электромагнитный замок, усилие 180 кг.' },
  { id: '8', name: 'Извещатель ИПР 513-3А', category: 'АПС', sku: 'APS-IPR-513', totalQuantity: 45, reserved: 12, available: 33, avgPrice: 620, minStock: 15, status: 'В наличии', description: 'Ручной пожарный извещатель.' },
];

export const mockReserves: Record<string, ProductReserve[]> = {
  '1': [
    { projectId: 'p1', projectName: 'Проект «Полярная 42»', quantity: 20, date: '2026-01-15' },
    { projectId: 'p2', projectName: 'Проект «Савёловский»', quantity: 15, date: '2026-01-22' },
  ],
  '2': [
    { projectId: 'p1', projectName: 'Проект «Полярная 42»', quantity: 4, date: '2026-01-18' },
    { projectId: 'p3', projectName: 'Проект «Речной»', quantity: 2, date: '2026-02-01' },
  ],
  '5': [
    { projectId: 'p2', projectName: 'Проект «Савёловский»', quantity: 10, date: '2026-01-20' },
  ],
  '6': [
    { projectId: 'p1', projectName: 'Проект «Полярная 42»', quantity: 1, date: '2026-01-10' },
    { projectId: 'p3', projectName: 'Проект «Речной»', quantity: 2, date: '2026-02-05' },
  ],
};

export const mockMovements: StockMovement[] = [
  { id: 'm1', date: '2026-02-10', type: 'in', quantity: 50, user: 'Иванов А.С.', note: 'Поставка от «ТД Рубеж»' },
  { id: 'm2', date: '2026-02-08', type: 'out', quantity: 20, user: 'Петров К.И.', note: 'Отгрузка на объект «Полярная 42»' },
  { id: 'm3', date: '2026-01-30', type: 'in', quantity: 100, user: 'Иванов А.С.', note: 'Поставка от «Болид»' },
  { id: 'm4', date: '2026-01-25', type: 'out', quantity: 15, user: 'Сидоров М.В.', note: 'Отгрузка на объект «Савёловский»' },
];

export const mockSerials: SerialNumber[] = [
  { sn: 'IP212-00451', status: 'На складе' },
  { sn: 'IP212-00452', status: 'В резерве', project: 'Проект «Полярная 42»' },
  { sn: 'IP212-00453', status: 'Установлено', project: 'Проект «Речной»' },
  { sn: 'IP212-00454', status: 'На складе' },
  { sn: 'IP212-00455', status: 'В резерве', project: 'Проект «Савёловский»' },
];

export const mockSuppliers: Supplier[] = [
  { id: 's1', name: 'ТД «Рубеж»' },
  { id: 's2', name: 'ООО «Болид»' },
  { id: 's3', name: 'Hikvision RU' },
  { id: 's4', name: 'ООО «КабельОпт»' },
];

export const mockInvoices: PurchaseInvoice[] = [
  { id: 'inv1', supplier: 'ТД «Рубеж»', invoiceNumber: 'СЧ-2026-0041', date: '2026-02-01', status: 'Оплачен', projectTag: '#Полярная_42', totalAmount: 45000, items: [{ productName: 'Извещатель ИП 212-141', quantity: 100, price: 450 }] },
  { id: 'inv2', supplier: 'Hikvision RU', invoiceNumber: 'СЧ-2026-0055', date: '2026-02-05', status: 'Товар в пути', projectTag: '#Речной', totalAmount: 84000, items: [{ productName: 'Видеорегистратор DS-7608NI-K2', quantity: 3, price: 28000 }] },
  { id: 'inv3', supplier: 'ООО «КабельОпт»', invoiceNumber: 'СЧ-2026-0060', date: '2026-02-08', status: 'На оплате', projectTag: '#Савёловский', totalAmount: 56000, items: [{ productName: 'Кабель КПСнг(А)-FRLS 2×0.75', quantity: 2000, price: 28 }] },
  { id: 'inv4', supplier: 'ООО «Болид»', invoiceNumber: 'СЧ-2026-0072', date: '2026-02-10', status: 'Ждем счет', projectTag: '#Полярная_42', totalAmount: 0, items: [{ productName: 'Блок питания РИП-12-3/17', quantity: 10, price: 2800 }] },
  { id: 'inv5', supplier: 'ТД «Рубеж»', invoiceNumber: 'СЧ-2026-0078', date: '2026-02-11', status: 'Счет получен', projectTag: '#Речной', totalAmount: 31000, items: [{ productName: 'Извещатель ИПР 513-3А', quantity: 50, price: 620 }] },
];

export const mockPurchaseRequests: PurchaseRequest[] = [
  { id: 'pr1', productId: '3', productName: 'Считыватель Matrix-II EH', projectId: 'p2', projectName: 'Проект «Савёловский»', quantity: 12, date: '2026-02-09', status: 'Новый' },
  { id: 'pr2', productId: '2', productName: 'Камера DS-2CD2143G2-I', projectId: 'p3', projectName: 'Проект «Речной»', quantity: 4, date: '2026-02-07', status: 'В работе' },
];
