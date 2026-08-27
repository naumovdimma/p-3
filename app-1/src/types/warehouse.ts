export type ProductCategory = 'АПС' | 'Видео' | 'СКУД' | 'Кабель' | 'Прочее';
export type ProductStatus = 'В наличии' | 'Мало' | 'Нет на складе';
export type InvoiceStatus = 'Ждем счет' | 'Счет получен' | 'На оплате' | 'Оплачен' | 'Товар в пути' | 'Принято на склад';

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  sku: string;
  image?: string;
  totalQuantity: number;
  reserved: number;
  available: number;
  avgPrice: number;
  minStock: number;
  status: ProductStatus;
  description?: string;
  specs?: string;
}

export interface ProductReserve {
  projectId: string;
  projectName: string;
  quantity: number;
  date: string;
}

export interface StockMovement {
  id: string;
  date: string;
  type: 'in' | 'out';
  quantity: number;
  user: string;
  note: string;
}

export interface SerialNumber {
  sn: string;
  status: 'На складе' | 'В резерве' | 'Установлено';
  project?: string;
}

export interface Supplier {
  id: string;
  name: string;
}

export interface PurchaseInvoice {
  id: string;
  supplier: string;
  invoiceNumber: string;
  date: string;
  status: InvoiceStatus;
  projectTag: string;
  totalAmount: number;
  items: { productName: string; quantity: number; price: number }[];
}

export interface PurchaseRequest {
  id: string;
  productId: string;
  productName: string;
  projectId: string;
  projectName: string;
  quantity: number;
  date: string;
  status: 'Новый' | 'В работе' | 'Закуплено';
}
