import { http } from './http-client';

export interface EisLookupResult {
  reg_number: string;
  url: string;
  title: string;
  customer: string;
  customer_inn: string;
  price_start: number | null;
  bid_security: number | null;
  contract_security: number | null;
  submission_deadline: string | null;
  status: string;
  law: string;
}

interface EisResponse {
  ok: boolean;
  data?: EisLookupResult;
  error?: string;
  url?: string;
}

/** Подтягивает данные закупки из открытых данных ЕИС по реестровому номеру. */
export async function lookupEisProcurement(regNumber: string): Promise<EisLookupResult> {
  const number = regNumber.replace(/\D/g, '');
  if (number.length < 9) {
    throw new Error('Введите реестровый номер закупки (не менее 9 цифр)');
  }

  const res = await http.get<EisResponse>('/eis/lookup', { number });
  if (!res.ok || !res.data) {
    throw new Error(res.error || 'Не удалось получить данные из ЕИС');
  }

  return res.data;
}
