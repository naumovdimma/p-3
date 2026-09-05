import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Receipt, FileDown, FileSignature, FileText } from 'lucide-react';
import { InvoiceModal } from './InvoiceModal';
import { ContractModal } from './ContractModal';
import { http } from '@/services/http-client';
import { PskSystemaCpForm } from './PskSystemaCpForm';

/** Справочник шаблонов документов: ручное формирование без привязки к проекту. */
export function DocumentTemplatesSection() {
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [contractOpen, setContractOpen] = useState(false);
  const [metadata, setMetadata] = useState<Array<{ id: number; name: string; type: string; description?: string }>>([]);
  const [metadataState, setMetadataState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [pskFormOpen, setPskFormOpen] = useState(false);
  useEffect(() => {
    http.get<typeof metadata>('/document-template').then(setMetadata).then(() => setMetadataState('ready')).catch(() => setMetadataState('error'));
  }, []);



  return (
    <div className="space-y-4">
      <div>
        <h2 className="typo-h2">Шаблоны документов</h2>
        <p className="typo-descriptor mt-1">
          Формирование документов на фирменном бланке шаблона. Для КП «ПСК СИСТЕМА» реквизиты и подписант
          зафиксированы в форме, без выбора проекта или другого юр. лица.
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

        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-lg bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))] flex items-center justify-center">
              <FileText size={20} />
            </div>
            <Badge variant="secondary" className="font-normal text-xs">PDF</Badge>
          </div>
          <div>
            <h3 className="typo-h3">Коммерческое предложение — деловой бланк</h3>
            <p className="typo-descriptor mt-1">
              Форма по образцу документа: фиксированные реквизиты ООО «ПСК СИСТЕМА», номер и дата, адрес объекта,
              таблица услуг, сроки, итоги и блок подписи.
            </p>
          </div>
          <div className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">Реквизиты ООО «ПСК СИСТЕМА» и оформление зафиксированы в шаблоне.</div>
          <Button variant="outline" size="sm" className="w-full gap-1.5" onClick={() => setPskFormOpen(true)}>
            <FileDown size={14} /> Заполнить и сформировать
          </Button>
        </div>

      </div>
      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="typo-h3">Каталог метаданных</h3>
        {metadataState === 'loading' && <p className="typo-descriptor mt-2">Загрузка…</p>}
        {metadataState === 'error' && <p className="text-sm text-destructive mt-2">Каталог метаданных недоступен</p>}
        {metadataState === 'ready' && metadata.length === 0 && <p className="typo-descriptor mt-2">Опубликованных шаблонов пока нет</p>}
        {metadataState === 'ready' && <div className="mt-2 space-y-2">
          {metadata.filter((item) => item.type !== 'cp').map((item) => (
            <div key={item.id} className="flex justify-between gap-3 text-sm">
              <span>{item.name}</span><Badge variant="outline">{item.type}</Badge>
            </div>
          ))}
        </div>}
      </div>

      <InvoiceModal open={invoiceOpen} onOpenChange={setInvoiceOpen} />
      <ContractModal open={contractOpen} onOpenChange={setContractOpen} />

      <PskSystemaCpForm open={pskFormOpen} onOpenChange={setPskFormOpen} />

    </div>
  );
}

