import type { DemoPayment, PeriodRange, PlanningEvent } from '@/types/finance-workspace';
import type { DailyPlanFlow, FinancePlanSummary } from './finance-plan-forecast';

/** Summarizes fictional payment examples for display when saved CRM plans are absent. */
export function summarizeDemoPayments(
  payments: DemoPayment[],
  period: PeriodRange,
  today: string,
): FinancePlanSummary {
  const visiblePayments = payments.filter((payment) => payment.date >= period.start && payment.date <= period.end);
  const sum = (rows: DemoPayment[]) => rows.reduce((total, payment) => total + payment.amount, 0);
  const overdue = visiblePayments.filter((payment) => payment.type === 'income' && payment.status === 'overdue');

  return {
    expectedReceipts: sum(visiblePayments.filter((payment) =>
      payment.type === 'income' && payment.status === 'expected' && payment.date >= today,
    )),
    overdueReceipts: sum(overdue),
    overduePlans: overdue.length,
    plannedPayouts: sum(visiblePayments.filter((payment) =>
      payment.type === 'expense' && ['scheduled', 'expected'].includes(payment.status) && payment.date >= today,
    )),
  };
}

export function summarizeDemoPlanningEvents(
  events: PlanningEvent[],
  start: string,
  end: string,
) {
  return events.reduce((totals, event) => {
    if (event.date < start || event.date > end) return totals;
    if (event.direction === 'in') totals.income += event.amount;
    else totals.expense += event.amount;
    return totals;
  }, { income: 0, expense: 0 });
}

/** Builds a clearly illustrative, date-bounded movement line from demo-only 1C examples. */
export function buildDemoPlanningFlows(
  events: PlanningEvent[],
  fromDate: string,
  throughDate: string,
): DailyPlanFlow[] {
  const byDate = new Map<string, { income: number; expense: number }>();
  for (const event of events) {
    if (event.date < fromDate || event.date > throughDate) continue;
    const day = byDate.get(event.date) ?? { income: 0, expense: 0 };
    day[event.direction === 'in' ? 'income' : 'expense'] += event.amount;
    byDate.set(event.date, day);
  }

  let cumulativeNetChange = 0;
  return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, amounts]) => {
    const netChange = amounts.income - amounts.expense;
    cumulativeNetChange += netChange;
    return { date, ...amounts, netChange, cumulativeNetChange };
  });
}
