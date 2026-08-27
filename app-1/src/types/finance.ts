export interface FinanceKPI {
  revenueForcast: number;
  accountsReceivable: number;
  receivableGrowing: boolean;
  freeCash: number;
  netMargin: number;
}

export interface CashFlowMonth {
  month: string;
  income: number;
  expense: number;
}

export interface FunnelStage {
  stage: string;
  amount: number;
}

export interface Debtor {
  id: string;
  object: string;
  client: string;
  amount: number;
  overdueDays: number;
  projectStage: string;
}

export interface SubscriptionPayment {
  objectId: string;
  objectName: string;
  payments: Record<string, 'paid' | 'invoiced' | 'debt'>;
}

export interface ProjectEconomics {
  id: string;
  name: string;
  incomes: { label: string; amount: number }[];
  directCosts: { label: string; amount: number }[];
  indirectCosts: { label: string; amount: number }[];
  plannedProfit: number;
  actualProfit: number;
}

export interface PayableBill {
  id: string;
  supplier: string;
  invoiceNumber: string;
  amount: number;
  dueDate: string;
  projectTag: string;
  priority: 'high' | 'medium' | 'low';
  aiNote?: string;
}

/* ── Revenue Analytics ── */
export interface RevenueComparison {
  period: string;
  current: number;
  previous: number;
}

export interface RevenueStructureItem {
  category: string;
  amount: number;
  color: string;
}

export interface QuarterForecast {
  quarter: string;
  pipelineAmount: number;
  contractsAmount: number;
  total: number;
}

/* ── Department Efficiency ── */
export interface DepartmentEfficiency {
  id: string;
  name: string;
  costs: number;
  output: number;
  outputLabel: string;
  profitability: 'high' | 'medium' | 'optimal' | 'stable';
}

/* ── OpEx ── */
export interface OpExItem {
  category: string;
  amount: number;
  color: string;
}

/* ── Margin Analysis ── */
export interface ProjectMargin {
  id: string;
  name: string;
  revenue: number;
  margin: number;
}
