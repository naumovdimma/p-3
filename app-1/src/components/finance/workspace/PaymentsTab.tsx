import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, FileText, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { PeriodRange } from '@/types/finance-workspace';
import { EmptyState, SectionTitle, StatusPill, WorkspaceDetailSheet } from './WorkspacePrimitives';
import { FinancePlansSection } from './FinancePlansSection';
import { demoPayments } from '@/services/finance-workspace-demo';
import { inPeriod, money, paymentStatusLabels, pillTone, shortDate } from '@/lib/finance-workspace';

type Focus = 'overdue' | 'payouts' | null;

export function PaymentsTab({ period, focus = null, focusRequestId = 0, onPlansChanged }: {
  period: PeriodRange;
  focus?: Focus;
  focusRequestId?: number;
  onPlansChanged: () => void;
}) {
  const [selectedPayment, setSelectedPayment] = useState<(typeof demoPayments)[number] | null>(null);
  const [createPlanRequestId, setCreatePlanRequestId] = useState(0);
  const actualPayments = useMemo(() => demoPayments
    .filter((payment) => payment.status === 'paid' && inPeriod(payment.actualDate ?? payment.date, period))
    .sort((left, right) => (right.actualDate ?? right.date).localeCompare(left.actualDate ?? left.date)), [period]);

  return (
    <div className="space-y-3">
      <Card className="overflow-hidden shadow-sm shadow-slate-950/[0.02]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-4 py-3">
          <div><SectionTitle title="Фактические операции" count={actualPayments.length} /><p className="mt-0.5 text-xs text-muted-foreground">Факт 1С · операции по выбранному периоду</p></div>
          <StatusPill tone="border-sky-200 bg-sky-50 text-sky-800">Факт 1С</StatusPill>
        </div>
        {actualPayments.length ? <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] table-fixed text-left text-sm">
            <thead className="bg-muted/35 text-muted-foreground"><tr>
              <th className="w-[110px] px-4 py-2.5 text-xs font-medium">Дата</th>
              <th className="w-[30%] px-3 py-2.5 text-xs font-medium">Контрагент / назначение</th>
              <th className="w-[25%] px-3 py-2.5 text-xs font-medium">Договор / проект</th>
              <th className="w-[155px] px-3 py-2.5 text-right text-xs font-medium">Сумма</th>
              <th className="w-[130px] px-4 py-2.5 text-xs font-medium">Статус</th>
            </tr></thead>
            <tbody>{actualPayments.map((payment) => <tr key={payment.id} tabIndex={0} role="button" onClick={() => setSelectedPayment(payment)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedPayment(payment); } }} className="h-[58px] cursor-pointer border-t border-border/60 transition-colors hover:bg-muted/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
              <td className="whitespace-nowrap px-4 py-2.5 text-xs text-muted-foreground">{shortDate(payment.actualDate ?? payment.date)}</td>
              <td className="truncate px-3 py-2.5"><span className="block truncate text-sm font-medium">{payment.counterparty}</span><span className="block truncate text-xs text-muted-foreground">{payment.purpose}</span></td>
              <td className="truncate px-3 py-2.5"><span className="block truncate text-sm">{payment.contractNo}</span><span className="block truncate text-xs text-muted-foreground">{payment.projectName}</span></td>
              <td className={`whitespace-nowrap px-3 py-2.5 text-right text-sm font-semibold tabular-nums ${payment.type === 'income' ? 'text-emerald-700' : 'text-foreground'}`}>
                <span className="inline-flex items-center justify-end gap-1.5">{payment.type === 'income' ? <ArrowDownLeft size={15} aria-hidden="true" /> : <ArrowUpRight size={15} aria-hidden="true" />}{payment.type === 'income' ? '+' : '−'}{money(payment.amount)}</span>
              </td>
              <td className="px-4 py-2.5"><StatusPill tone={pillTone(payment.status)}>{paymentStatusLabels[payment.status]}</StatusPill></td>
            </tr>)}</tbody>
          </table>
        </div> : <div className="p-3 sm:p-4"><EmptyState title="Фактических операций за период нет" compact icon={FileText} action={<Button size="sm" className="h-8 gap-1.5" onClick={() => setCreatePlanRequestId((current) => current + 1)}><Plus size={14} />Добавить плановый платёж</Button>}>
          Доступные к учёту операции появятся в реестре после получения данных 1С.
        </EmptyState></div>}
      </Card>

      <FinancePlansSection
        period={period}
        focus={focus}
        focusRequestId={focusRequestId}
        createRequestId={createPlanRequestId}
        onPlansChanged={onPlansChanged}
      />

      <WorkspaceDetailSheet open={!!selectedPayment} onOpenChange={(open) => { if (!open) setSelectedPayment(null); }}
        title={selectedPayment?.counterparty ?? 'Операция'}
        description={selectedPayment ? `${selectedPayment.contractNo} · факт 1С` : undefined}
        status={selectedPayment ? { label: paymentStatusLabels[selectedPayment.status], tone: pillTone(selectedPayment.status) } : undefined}
        amount={selectedPayment && <><p className="text-xs text-muted-foreground">Сумма операции</p><p className={`mt-1 text-2xl font-semibold tabular-nums ${selectedPayment.type === 'income' ? 'text-emerald-700' : ''}`}>{selectedPayment.type === 'income' ? '+' : '−'}{money(selectedPayment.amount)}</p></>}>
        {selectedPayment && <section className="space-y-2 text-sm"><p>{selectedPayment.purpose}</p><p className="text-muted-foreground">Проект: {selectedPayment.projectName}</p><p className="text-muted-foreground">Дата операции: {shortDate(selectedPayment.actualDate ?? selectedPayment.date)}</p><p className="text-muted-foreground">Источник: 1С</p><p className="text-muted-foreground">Связанные документы: {selectedPayment.documents.length ? selectedPayment.documents.join(', ') : 'Нет данных'}</p></section>}
      </WorkspaceDetailSheet>
    </div>
  );
}
