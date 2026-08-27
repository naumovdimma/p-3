import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Receipt, FileDown, FileSignature } from 'lucide-react';
import { InvoiceModal } from './InvoiceModal';
import { ContractModal } from './ContractModal';

/** Справочник шаблонов документов: ручное формирование без привязки к проекту. */
export function DocumentTemplatesSection() {
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [contractOpen, setContractOpen] = useState(false);


  return (
    <div className="space-y-4">
      <div>
        <h2 className="typo-h2">Шаблоны документов</h2>
        <p className="typo-descriptor mt-1">
          Формирование документов на фирменном бланке ООО «Р-3 ГРУП». В карточке проекта те же шаблоны
          заполняются автоматически из состава КП.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-3">
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-lg bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))] flex items-center justify-center">
              <Receipt size={20} />
            </div>
            <Badge variant="secondary" className="font-normal text-xs">PDF</Badge>
          </div>
          <div>
            <h3 className="typo-h3">Счёт на оплату</h3>
            <p className="typo-descriptor mt-1">
              Реквизиты сторон, банковские данные, таблица позиций, НДС, сумма прописью, печать и подпись.
            </p>
          </div>
          <Button variant="outline" size="sm" className="w-full gap-1.5" onClick={() => setInvoiceOpen(true)}>
            <FileDown size={14} /> Заполнить и сформировать
          </Button>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-lg bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success))] flex items-center justify-center">
              <FileSignature size={20} />
            </div>
            <Badge variant="secondary" className="font-normal text-xs">PDF</Badge>
          </div>
          <div>
            <h3 className="typo-h3">Договор подряда</h3>
            <p className="typo-descriptor mt-1">
              Типовой договор с редактируемыми пунктами, Приложение № 1 (сметный расчёт) и Приложение № 2
              (техническое задание).
            </p>
          </div>
          <Button variant="outline" size="sm" className="w-full gap-1.5" onClick={() => setContractOpen(true)}>
            <FileDown size={14} /> Заполнить и сформировать
          </Button>
        </div>

      </div>

      <InvoiceModal open={invoiceOpen} onOpenChange={setInvoiceOpen} />
      <ContractModal open={contractOpen} onOpenChange={setContractOpen} />

    </div>
  );
}

