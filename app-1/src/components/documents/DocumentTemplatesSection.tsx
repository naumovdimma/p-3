import { type ReactNode, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Receipt, FileDown, FileSignature, FileText } from 'lucide-react';
import { InvoiceModal } from './InvoiceModal';
import { ContractModal } from './ContractModal';
import { http } from '@/services/http-client';
import { PskSystemaCpForm } from './PskSystemaCpForm';
import {
  groupDocumentTemplateMetadata,
  STATIC_DOCUMENT_TEMPLATES,
  type DocumentTemplateGroup,
  type DocumentTemplateMetadata,
} from './document-template-groups';
import { legalEntitiesApi, subscribeLegalEntities, type LegalEntity } from '@/services/legal-entities';

type MetadataState = 'loading' | 'ready' | 'error';

function LinkedEntities({ item, entities }: { item: DocumentTemplateMetadata; entities: LegalEntity[] }) {
  const linked = entities.filter((entity) => String(entity.document_template_id) === String(item.id));

  return (
    <p className="text-xs text-muted-foreground">
      {linked.length > 0
        ? `Привязан к: ${linked.map((entity) => entity.name).join(', ')}`
        : 'Не привязан — выберите его в карточке юр. лица'}
    </p>
  );
}

function MetadataTemplateCard({ item, entities }: { item: DocumentTemplateMetadata; entities: LegalEntity[] }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <h4 className="typo-h3">{item.name}</h4>
        <Badge variant="outline" className="shrink-0 font-normal text-xs">{item.type}</Badge>
      </div>
      {item.description && <p className="typo-descriptor">{item.description}</p>}
      {item.type === 'cp' && (
        <LinkedEntities item={item} entities={entities} />
      )}
    </div>
  );
}

function CpTemplateCard({
  item,
  entities,
  onOpenPsk,
}: {
  item: DocumentTemplateMetadata;
  entities: LegalEntity[];
  onOpenPsk: () => void;
}) {
  const isPskSystema = item.template_key === 'cp_psk_systema';
  const isR3 = item.template_key === 'cp_r3';

  return (
    <div className="h-full rounded-xl border border-border bg-card p-4 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="w-10 h-10 rounded-lg bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))] flex items-center justify-center">
          <FileText size={20} />
        </div>
        <Badge variant="secondary" className="shrink-0 font-normal text-xs">PDF</Badge>
      </div>

      <div>
        <h4 className="typo-h3">{item.name}</h4>
        {item.description && <p className="typo-descriptor mt-1">{item.description}</p>}
      </div>

      <LinkedEntities item={item} entities={entities} />

      {isPskSystema && (
        <>
          <div className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            Реквизиты ООО «ПСК СИСТЕМА» и оформление зафиксированы в шаблоне.
          </div>
          <Button variant="outline" size="sm" className="w-full gap-1.5 mt-auto" onClick={onOpenPsk}>
            <FileDown size={14} /> Заполнить и сформировать
          </Button>
        </>
      )}

      {isR3 && (
        <div className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground mt-auto">
          Источник запуска: <span className="font-medium text-foreground">Проекты и ежемесячные услуги</span>.
          Формируется из карточек проектов и ежемесячных услуг.
        </div>
      )}
    </div>
  );
}

function MetadataStateMessage({ state }: { state: MetadataState }) {
  if (state === 'ready') return null;

  return (
    <div className={`rounded-md px-3 py-2 text-xs sm:col-span-2 ${state === 'error' ? 'bg-destructive/10 text-destructive' : 'bg-muted/50 text-muted-foreground'}`}>
      {state === 'error' ? 'Дополнительные шаблоны каталога недоступны' : 'Дополнительные шаблоны загружаются…'}
    </div>
  );
}

function TemplateGroup({
  id,
  title,
  description,
  count,
  metadata,
  metadataState,
  entities,
  renderMetadata = true,
  children,
}: {
  id: DocumentTemplateGroup;
  title: string;
  description: string;
  count: number;
  metadata: DocumentTemplateMetadata[];
  metadataState: MetadataState;
  entities: LegalEntity[];
  renderMetadata?: boolean;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-templates-title`} className="rounded-xl border border-border bg-muted/20 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id={`${id}-templates-title`} className="typo-h3">{title}</h3>
          <p className="typo-descriptor mt-1">{description}</p>
        </div>
        <Badge variant="secondary" className="shrink-0 font-normal text-xs">{count}</Badge>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {children}
        {renderMetadata && metadata.map((item) => <MetadataTemplateCard key={item.id} item={item} entities={entities} />)}
        <MetadataStateMessage state={metadataState} />
      </div>
    </section>
  );
}

/** Справочник шаблонов документов: ручное формирование без привязки к проекту. */
export function DocumentTemplatesSection() {
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [contractOpen, setContractOpen] = useState(false);
  const [metadata, setMetadata] = useState<DocumentTemplateMetadata[]>([]);
  const [metadataState, setMetadataState] = useState<MetadataState>('loading');
  const [pskFormOpen, setPskFormOpen] = useState(false);
  const [entities, setEntities] = useState<LegalEntity[]>(() => legalEntitiesApi.list());

  useEffect(() => {
    http.get<DocumentTemplateMetadata[]>('/document-template')
      .then(setMetadata)
      .then(() => setMetadataState('ready'))
      .catch(() => setMetadataState('error'));
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeLegalEntities(() => setEntities(legalEntitiesApi.list()));
    void legalEntitiesApi.load().catch(() => undefined);
    return unsubscribe;
  }, []);

  const groupedMetadata = groupDocumentTemplateMetadata(metadata);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="typo-h2">Шаблоны документов</h2>
        <p className="typo-descriptor mt-1">
          Формирование документов на фирменном бланке шаблона. Для КП «ПСК СИСТЕМА» реквизиты и подписант
          зафиксированы в форме, без выбора проекта или другого юр. лица.
        </p>
      </div>

      <TemplateGroup
        id="cp"
        title="Коммерческие предложения"
        description="Шаблоны КП, которые можно заполнять и запускать из справочника или других рабочих разделов."
        count={groupedMetadata.cp.length}
        metadata={groupedMetadata.cp}
        metadataState={metadataState}
        entities={entities}
        renderMetadata={false}
      >
        {groupedMetadata.cp.map((item) => (
          <CpTemplateCard key={item.id} item={item} entities={entities} onOpenPsk={() => setPskFormOpen(true)} />
        ))}
      </TemplateGroup>

      <TemplateGroup
        id="contract"
        title="Договоры"
        description="Шаблоны договоров для запуска из справочника и связанных рабочих процессов."
        count={groupedMetadata.contract.length + 1}
        metadata={groupedMetadata.contract}
        metadataState={metadataState}
        entities={entities}
      >
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-lg bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success))] flex items-center justify-center">
              <FileSignature size={20} />
            </div>
            <Badge variant="secondary" className="font-normal text-xs">PDF</Badge>
          </div>
          <div>
            <h4 className="typo-h3">{STATIC_DOCUMENT_TEMPLATES.contract.name}</h4>
            <p className="typo-descriptor mt-1">
              Типовой договор с редактируемыми пунктами, Приложение № 1 (сметный расчёт) и Приложение № 2
              (техническое задание).
            </p>
          </div>
          <Button variant="outline" size="sm" className="w-full gap-1.5" onClick={() => setContractOpen(true)}>
            <FileDown size={14} /> Заполнить и сформировать
          </Button>
        </div>
      </TemplateGroup>

      <TemplateGroup
        id="other"
        title="Прочие документы"
        description="Счета, акты, заявки и другие шаблоны, которые не относятся к КП или договорам."
        count={groupedMetadata.other.length + 1}
        metadata={groupedMetadata.other}
        metadataState={metadataState}
        entities={entities}
      >
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-lg bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))] flex items-center justify-center">
              <Receipt size={20} />
            </div>
            <Badge variant="secondary" className="font-normal text-xs">PDF</Badge>
          </div>
          <div>
            <h4 className="typo-h3">{STATIC_DOCUMENT_TEMPLATES.invoice.name}</h4>
            <p className="typo-descriptor mt-1">
              Реквизиты сторон, банковские данные, таблица позиций, НДС, сумма прописью, печать и подпись.
            </p>
          </div>
          <Button variant="outline" size="sm" className="w-full gap-1.5" onClick={() => setInvoiceOpen(true)}>
            <FileDown size={14} /> Заполнить и сформировать
          </Button>
        </div>
      </TemplateGroup>

      <InvoiceModal open={invoiceOpen} onOpenChange={setInvoiceOpen} />
      <ContractModal open={contractOpen} onOpenChange={setContractOpen} />
      <PskSystemaCpForm open={pskFormOpen} onOpenChange={setPskFormOpen} />
    </div>
  );
}
