import { OperationalAnalytics } from './OperationalAnalytics';

export function FinanceDashboard() {
  return (
    <div className="flex flex-col h-full overflow-auto scrollbar-thin px-6 pt-4 pb-6">
      <OperationalAnalytics />
    </div>
  );
}
