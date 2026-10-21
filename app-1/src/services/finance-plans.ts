import { http, isBackendAvailable } from '@/services/http-client';

export type FinancePlanDirection = 'income' | 'expense';
export type FinancePlanStatus = 'planned' | 'cancelled';

export interface FinancePlanRecord {
  id: string;
  direction: FinancePlanDirection;
  counterparty: string;
  purpose: string;
  projectName: string;
  contractNo: string;
  amount: number;
  plannedDate: string;
  status: FinancePlanStatus;
  source: 'CRM';
}

export interface FinancePlanInput {
  direction: FinancePlanDirection;
  counterparty: string;
  purpose: string;
  projectName: string;
  contractNo: string;
  amount: number;
  plannedDate: string;
}

interface ServerFinancePlan {
  id: number | string;
  direction: FinancePlanDirection;
  counterparty: string;
  purpose: string;
  project_name: string;
  contract_no?: string | null;
  amount: number | string;
  planned_date: string;
  status: FinancePlanStatus;
}

function fromServer(row: ServerFinancePlan): FinancePlanRecord {
  return {
    id: String(row.id),
    direction: row.direction,
    counterparty: row.counterparty,
    purpose: row.purpose,
    projectName: row.project_name,
    contractNo: row.contract_no ?? '',
    amount: Number(row.amount),
    plannedDate: row.planned_date,
    status: row.status,
    source: 'CRM',
  };
}

function toServer(input: FinancePlanInput) {
  return {
    direction: input.direction,
    counterparty: input.counterparty.trim(),
    purpose: input.purpose.trim(),
    project_name: input.projectName.trim(),
    contract_no: input.contractNo.trim() || null,
    amount: input.amount,
    planned_date: input.plannedDate,
  };
}

async function ensureBackend() {
  if (!(await isBackendAvailable())) {
    throw new Error('Сервер CRM недоступен. Плановый платёж не сохранён.');
  }
}

export const financePlansApi = {
  async listAll(): Promise<FinancePlanRecord[]> {
    await ensureBackend();
    const rows = await http.get<ServerFinancePlan[]>('/finance-plan');
    return rows.map(fromServer);
  },
  async list(start: string, end: string): Promise<FinancePlanRecord[]> {
    await ensureBackend();
    const rows = await http.get<ServerFinancePlan[]>('/finance-plan', { start, end });
    return rows.map(fromServer);
  },
  async create(input: FinancePlanInput): Promise<FinancePlanRecord> {
    await ensureBackend();
    return fromServer(await http.post<ServerFinancePlan>('/finance-plan', toServer(input)));
  },
  async update(id: string, input: FinancePlanInput): Promise<FinancePlanRecord> {
    await ensureBackend();
    return fromServer(await http.patch<ServerFinancePlan>('/finance-plan/update', { id: Number(id), ...toServer(input) }));
  },
  async cancel(id: string): Promise<FinancePlanRecord> {
    await ensureBackend();
    return fromServer(await http.post<ServerFinancePlan>('/finance-plan/cancel', { id: Number(id) }));
  },
};
