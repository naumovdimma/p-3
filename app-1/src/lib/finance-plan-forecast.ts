import type { FinancePlanRecord } from '@/services/finance-plans';

export interface DailyPlanFlow {
  date: string;
  income: number;
  expense: number;
  netChange: number;
  cumulativeNetChange: number;
}

export interface FinancePlanSummary {
  expectedReceipts: number;
  overdueReceipts: number;
  overduePlans: number;
  plannedPayouts: number;
}

export function summarizeFinancePlans(plans: FinancePlanRecord[], today: string): FinancePlanSummary {
  const activePlans = plans.filter((plan) => plan.status === 'planned');
  return {
    expectedReceipts: sum(activePlans.filter((plan) => plan.direction === 'income' && plan.plannedDate >= today)),
    overdueReceipts: sum(activePlans.filter((plan) => plan.direction === 'income' && plan.plannedDate < today)),
    overduePlans: activePlans.filter((plan) => plan.plannedDate < today).length,
    plannedPayouts: sum(activePlans.filter((plan) => plan.direction === 'expense' && plan.plannedDate >= today)),
  };
}

/** Builds a projection of known CRM-plan movements, not an account balance. */
export function buildKnownPlanFlows(plans: FinancePlanRecord[], fromDate: string): DailyPlanFlow[] {
  const byDate = new Map<string, { income: number; expense: number }>();
  for (const plan of plans) {
    if (plan.status !== 'planned' || plan.plannedDate < fromDate) continue;
    const day = byDate.get(plan.plannedDate) ?? { income: 0, expense: 0 };
    day[plan.direction] += plan.amount;
    byDate.set(plan.plannedDate, day);
  }

  let cumulativeNetChange = 0;
  return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, amounts]) => {
    const netChange = amounts.income - amounts.expense;
    cumulativeNetChange += netChange;
    return { date, ...amounts, netChange, cumulativeNetChange };
  });
}

function sum(plans: FinancePlanRecord[]) {
  return plans.reduce((total, plan) => total + plan.amount, 0);
}
