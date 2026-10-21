import { useState } from 'react';
import { Card } from '@/components/ui/card';
import type { PeriodRange } from '@/types/finance-workspace';
import { EmptyState, SectionTitle, StatusPill, WorkspaceDetailSheet } from './WorkspacePrimitives';
import { FinancePlansSection } from './FinancePlansSection';
import { demoPayments } from '@/services/finance-workspace-demo';
import { money, paymentStatusLabels, shortDate } from '@/lib/finance-workspace';

type Focus = 'overdue' | 'payouts' | null;

export function PaymentsTab({ period, focus = null, focusRequestId = 0, onPlansChanged }: {
  period: PeriodRange;
  focus?: Focus;
  focusRequestId?: number;
  onPlansChanged: () => void;
}) {
  const [selectedPayment, setSelectedPayment] = useState<(typeof demoPayments)[number] | null>(null);
  const visibleDemoPayments = demoPayments.filter((payment) => payment.date >= period.start && payment.date <= period.end);
  return (
    <div className="space-y-3">
      <Card className="overflow-hidden">
        <div className="border-b p-3">
          <SectionTitle title="Фактические операции · демо-выгрузка 1С" />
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
              {visibleDemoPayments.map((payment) => <tr key={payment.id} tabIndex={0} role="button" onClick={() => setSelectedPayment(payment)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setSelectedPayment(payment); }} className="h-12 cursor-pointer border-t hover:bg-muted/30">
                <td className="whitespace-nowrap px-3 py-2.5">{shortDate(payment.actualDate ?? payment.date)}</td>
                <td className="truncate px-3 py-2.5"><span className="block truncate font-medium">{payment.counterparty}</span><span className="block truncate text-xs text-muted-foreground">{payment.purpose}</span></td>
                <td className="truncate px-3 py-2.5"><span className="block truncate">{payment.contractNo}</span><span className="block truncate text-xs text-muted-foreground">{payment.projectName}</span></td>
                <td className={`whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums ${payment.type === 'income' ? 'text-emerald-700' : ''}`}>{payment.type === 'income' ? '+' : '−'}{money(payment.amount)}</td>
                <td className="px-3 py-2.5"><StatusPill>{paymentStatusLabels[payment.status]}</StatusPill></td>
              </tr>)}
              {!visibleDemoPayments.length && <tr>
                <td colSpan={5} className="p-4">
                  <EmptyState title="Нет операций за период">Измените период, чтобы увидеть демонстрационные операции.</EmptyState>
                </td>
              </tr>}
            </tbody>
          </table>
        </div>
      </Card>

      <FinancePlansSection period={period} focus={focus} focusRequestId={focusRequestId} onPlansChanged={onPlansChanged} />
      <WorkspaceDetailSheet open={!!selectedPayment} onOpenChange={(open) => { if (!open) setSelectedPayment(null); }}
        title={selectedPayment?.counterparty ?? 'Операция'}
        description={selectedPayment ? `${selectedPayment.contractNo} · имитация выгрузки 1С` : undefined}
        status={selectedPayment ? { label: paymentStatusLabels[selectedPayment.status] } : undefined}
        amount={selectedPayment && <><p className="text-xs text-muted-foreground">Сумма операции · пример</p><p className="mt-1 text-2xl font-semibold tabular-nums">{selectedPayment.type === 'income' ? '+' : '−'}{money(selectedPayment.amount)}</p></>}>
        {selectedPayment && <section className="space-y-2 text-sm"><p>{selectedPayment.purpose}</p><p className="text-muted-foreground">Проект: {selectedPayment.projectName}</p><p className="text-muted-foreground">Плановая дата: {shortDate(selectedPayment.date)}</p><p className="text-muted-foreground">Фактическая дата: {selectedPayment.actualDate ? shortDate(selectedPayment.actualDate) : 'Нет данных'}</p><p className="text-muted-foreground">Источник: 1С · демонстрационные данные</p><p className="text-muted-foreground">Связанные документы: {selectedPayment.documents.length ? selectedPayment.documents.join(', ') : 'Нет данных'}</p></section>}
      </WorkspaceDetailSheet>
    </div>
  );
}
