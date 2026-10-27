export type PaymentType = 'income' | 'expense';
export type PaymentStatus = 'scheduled' | 'expected' | 'paid' | 'overdue' | 'cancelled';
export type ClosingStatus = 'waiting' | 'ready' | 'processing' | 'documents' | 'closed' | 'error';
export type DocumentStatus = 'not_created' | 'created' | 'sent' | 'signed' | 'attention' | 'error';
export type DocumentAcceptanceStatus = 'accepted' | 'not_accepted' | 'pending' | 'review' | 'unknown';

export interface PaymentHistoryItem {
  date: string;
  text: string;
}

export interface DemoPayment {
  id: string;
  date: string;
  type: PaymentType;
  counterparty: string;
  projectName: string;
  projectId?: string;
  contractNo: string;
  purpose: string;
  amount: number;
  status: PaymentStatus;
  source: 'Демо';
  actualDate?: string;
  documents: string[];
  history: PaymentHistoryItem[];
}

export interface ClosingCycle {
  month: string;
  realization: string;
  upd: string;
  invoice: string;
  payment: string;
}

export interface DemoContract {
  id: string;
  number: string;
  counterparty: string;
  service: string;
  startDate: string;
  endDate: string;
  monthlyAmount: number;
  calculationMonth: string;
  status: ClosingStatus;
  projectName: string;
  projectId?: string;
  documentSummary: string;
  cycles: ClosingCycle[];
  warning?: string;
}

export interface DemoDocument {
  id: string;
  number: string;
  type: string;
  date: string;
  counterparty: string;
  contractNo: string;
  amount: number;
  status: DocumentStatus;
  acceptanceStatus: DocumentAcceptanceStatus;
  source: 'Демо';
  fileName?: string;
  projectName: string;
}

export interface DemoFinanceProject {
  id: string;
  crmProjectId?: string;
  sampleProjectName?: string;
  number: string;
  name: string;
  customer: string;
  responsible: string;
  contractAmount: number;
  received: number;
  expected: number;
  plannedExpenses: number;
  actualExpenses: number;
  status: 'stable' | 'attention' | 'risk';
}

export interface PlanningEvent {
  id: string;
  date: string;
  kind: 'Поступление' | 'Выплата' | 'Налог' | 'Закупка' | 'Просрочка';
  title: string;
  counterparty: string;
  projectName: string;
  contractNo: string;
  amount: number;
  direction: 'in' | 'out';
}

export type PeriodMode = 'month' | 'quarter' | 'year' | 'custom';

export interface PeriodRange {
  mode: PeriodMode;
  start: string;
  end: string;
}
