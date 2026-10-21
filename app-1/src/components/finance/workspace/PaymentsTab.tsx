import { Card } from '@/components/ui/card';
import type { PeriodRange } from '@/types/finance-workspace';
import { EmptyState, SectionTitle } from './WorkspacePrimitives';
import { FinancePlansSection } from './FinancePlansSection';
import { DemoPaymentsPanel } from './DemoPaymentsPanel';

type Focus = 'overdue' | 'payouts' | null;

export function PaymentsTab({ period, focus = null, focusRequestId = 0, onPlansChanged }: {
  period: PeriodRange;
  focus?: Focus;
  focusRequestId?: number;
  onPlansChanged: () => void;
}) {
  return (
    <div className="space-y-3">
      <Card className="overflow-hidden">
        <div className="border-b p-3">
          <SectionTitle title="Фактические операции из 1С" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] table-fixed text-left text-sm">
            <thead className="bg-muted/60 text-muted-foreground">
              <tr>
                <th className="w-[110px] px-3 py-2.5 font-medium">Дата</th>
                <th className="w-[30%] px-3 py-2.5 font-medium">Контрагент / назначение</th>
                <th className="w-[25%] px-3 py-2.5 font-medium">Договор / проект</th>
                <th className="w-[150px] px-3 py-2.5 text-right font-medium">Сумма</th>
                <th className="w-[150px] px-3 py-2.5 font-medium">Статус</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={5} className="p-4">
                  <EmptyState title="Фактические операции пока не получены">
                    Здесь будут только записи из 1С. Планы CRM и учебные примеры в этот реестр не попадают.
                  </EmptyState>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      <FinancePlansSection period={period} focus={focus} focusRequestId={focusRequestId} onPlansChanged={onPlansChanged} />
      <DemoPaymentsPanel />
    </div>
  );
}
