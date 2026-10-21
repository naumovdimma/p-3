import { describe, expect, it } from 'vitest';
import type { FinancePlanRecord } from '@/services/finance-plans';
import { buildKnownPlanFlows, summarizeFinancePlans } from './finance-plan-forecast';

const plan = (overrides: Partial<FinancePlanRecord>): FinancePlanRecord => ({
  id: '1', direction: 'income', counterparty: 'Контрагент', purpose: 'Оплата', projectName: 'Проект',
  contractNo: '', amount: 100, plannedDate: '2026-10-22', status: 'planned', source: 'CRM', ...overrides,
});

describe('finance plan flow calculations', () => {
  it('summarizes only active plans and separates overdue from future flows', () => {
    const summary = summarizeFinancePlans([
      plan({ id: 'expected', amount: 120 }),
      plan({ id: 'overdue', amount: 30, plannedDate: '2026-10-20' }),
      plan({ id: 'payout', direction: 'expense', amount: 70 }),
      plan({ id: 'cancelled', amount: 900, status: 'cancelled' }),
    ], '2026-10-21');

    expect(summary).toEqual({ expectedReceipts: 120, overdueReceipts: 30, overduePlans: 1, plannedPayouts: 70 });
  });

  it('builds net known movements without treating the cumulative change as an opening balance', () => {
    const flows = buildKnownPlanFlows([
      plan({ id: 'income', amount: 200 }),
      plan({ id: 'expense', direction: 'expense', amount: 250 }),
      plan({ id: 'past', plannedDate: '2026-10-20', amount: 1000 }),
      plan({ id: 'cancelled', plannedDate: '2026-10-23', status: 'cancelled', amount: 1000 }),
    ], '2026-10-21');

    expect(flows).toEqual([{
      date: '2026-10-22', income: 200, expense: 250, netChange: -50, cumulativeNetChange: -50,
    }]);
  });
});
