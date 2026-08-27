import { useState } from 'react';
import { FinanceKPICards } from './FinanceKPICards';
import { CashFlowChart } from './CashFlowChart';
import { MoneyFunnelChart } from './MoneyFunnelChart';
import { DebtorsTable } from './DebtorsTable';
import { SubscriptionCalendar } from './SubscriptionCalendar';
import { ProjectEconomicsModal } from './ProjectEconomicsModal';
import { PayableBillsModal } from './PayableBillsModal';

import { RevenueAnalytics } from './RevenueAnalytics';
import { DepartmentEfficiencyTable } from './DepartmentEfficiencyTable';
import { OpExBreakdown } from './OpExBreakdown';
import { MarginAnalysis } from './MarginAnalysis';
import { Button } from '@/components/ui/button';
import { FileText } from 'lucide-react';

export function FinanceDashboard() {
  const [showEconomics, setShowEconomics] = useState(false);
  const [showBills, setShowBills] = useState(false);

  return (
    <div className="flex flex-col h-full overflow-auto scrollbar-thin">
      <div className="px-6 pt-4 pb-6 space-y-8">
        {/* AI Insights removed */}

        {/* KPI Cards */}
        <FinanceKPICards />

        {/* 1. Revenue Analytics — YoY, Pie, Quarter forecast */}
        <RevenueAnalytics />

        {/* Charts row — Cash Flow & Funnel */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <CashFlowChart />
          <MoneyFunnelChart />
        </div>

        {/* 2. Department Efficiency */}
        <DepartmentEfficiencyTable />

        {/* 3. OpEx Breakdown */}
        <OpExBreakdown />

        {/* 4. Margin Analysis */}
        <MarginAnalysis />

        {/* Action buttons */}
        <div className="flex gap-3">
          <Button variant="outline" size="sm" onClick={() => setShowEconomics(true)}>
            Экономика проекта
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowBills(true)}>
            <FileText size={16} />
            Счета к оплате
          </Button>
        </div>

        {/* Debtors */}
        <DebtorsTable />

        {/* Subscription payments */}
        <SubscriptionCalendar />
      </div>

      {showEconomics && <ProjectEconomicsModal onClose={() => setShowEconomics(false)} />}
      {showBills && <PayableBillsModal onClose={() => setShowBills(false)} />}
    </div>
  );
}
