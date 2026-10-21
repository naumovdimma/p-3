import { useMemo, useState } from 'react';
import { ExternalLink, FileText, Search } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { inPeriod, money, shortDate } from '@/lib/finance-workspace';
import type { PeriodRange } from '@/types/finance-workspace';
import { EmptyState, SectionTitle, StatusPill, WorkspaceDetailSheet } from './WorkspacePrimitives';
import { demoDocuments } from '@/services/finance-workspace-demo';
import { documentStatusLabels } from '@/lib/finance-workspace';

export interface AccountingDocument {
  id: string;
  type: string;
  number: string;
  date: string;
  counterparty: string;
  contractNo?: string | null;
  amount?: number | null;
  status?: string | null;
  lastUpdatedAt?: string | null;
  fileName?: string | null;
  fileUrl?: string | null;
  projectName?: string | null;
  projectId?: string | null;
  isDemo?: boolean;
}

interface Props {
  period: PeriodRange;
  documents?: AccountingDocument[];
}

export function DocumentsTab({ period, documents }: Props) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [fileFilter, setFileFilter] = useState('all');
  const [selected, setSelected] = useState<AccountingDocument | null>(null);

  const useDemoDocuments = !documents?.length;
  const demoDocumentRows: AccountingDocument[] = demoDocuments.map((document) => ({
    id: document.id, type: document.type, number: document.number, date: document.date,
    counterparty: document.counterparty, contractNo: document.contractNo, amount: document.amount,
    status: documentStatusLabels[document.status], lastUpdatedAt: `${document.date}T18:00:00`,
    fileName: document.fileName, projectName: document.projectName, isDemo: true,
  }));
  const sourceDocuments = useDemoDocuments ? demoDocumentRows : documents;
  const rows = useMemo(() => sourceDocuments.filter((document) => {
    const text = `${document.number} ${document.type} ${document.counterparty} ${document.contractNo ?? ''} ${document.projectName ?? ''}`.toLowerCase();
    return inPeriod(document.date, period)
      && (!query || text.includes(query.toLowerCase()))
      && (type === 'all' || document.type === type)
      && (fileFilter === 'all' || (fileFilter === 'available' ? Boolean(document.fileUrl) : !document.fileUrl));
  }), [sourceDocuments, period, query, type, fileFilter]);

  const types = [...new Set(sourceDocuments.map((document) => document.type))];

  return (
    <div className="space-y-3">
      <Card className="overflow-hidden">
        <div className="space-y-3 border-b p-3">
          <SectionTitle title={useDemoDocuments ? 'Бухгалтерские документы · демо-выгрузка 1С' : 'Бухгалтерские документы · 1С'} count={rows.length} />
          <div className="flex flex-wrap items-center gap-2 rounded-md bg-muted/20 p-2">
            <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
              <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input aria-label="Поиск документов" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Номер, контрагент, договор" className="h-8 bg-card pl-8 text-sm" />
            </div>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger aria-label="Тип документа" className="h-8 w-[180px] bg-card text-sm"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">Все типы</SelectItem>{types.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={fileFilter} onValueChange={setFileFilter}>
              <SelectTrigger aria-label="Наличие файла" className="h-8 w-[180px] bg-card text-sm"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">Файл: любой</SelectItem><SelectItem value="available">Файл доступен</SelectItem><SelectItem value="missing">Без файла</SelectItem></SelectContent>
            </Select>
          </div>
        </div>

        {rows.length ? <>
          <div className="hidden overflow-hidden md:block">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="bg-muted/60 text-muted-foreground"><tr>
                <th className="w-[23%] px-3 py-2.5 font-medium">Документ</th><th className="w-[19%] px-3 py-2.5 font-medium">Контрагент</th><th className="w-[19%] px-3 py-2.5 font-medium">Договор</th><th className="w-[130px] px-3 py-2.5 text-right font-medium">Сумма</th><th className="w-[110px] px-3 py-2.5 font-medium">Дата</th><th className="w-[150px] px-3 py-2.5 font-medium">Статус</th>
              </tr></thead>
              <tbody>{rows.map((document) => <tr key={document.id} tabIndex={0} role="button" onClick={() => setSelected(document)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(document); } }} className="h-12 cursor-pointer border-t hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
                <td className="truncate px-3 py-2.5"><span className="block truncate font-medium">{document.type} № {document.number}</span><span className="block truncate text-xs text-muted-foreground">{document.projectName ?? 'Проект не указан'}</span></td>
                <td className="truncate px-3 py-2.5">{document.counterparty}</td><td className="truncate px-3 py-2.5">{document.contractNo || 'Нет данных'}</td><td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{document.amount == null ? 'Нет данных' : money(document.amount)}</td><td className="whitespace-nowrap px-3 py-2.5">{shortDate(document.date)}</td><td className="px-3 py-2.5"><StatusPill>{document.status || 'Нет данных'}</StatusPill></td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="space-y-2 p-2 md:hidden">{rows.map((document) => <button key={document.id} type="button" onClick={() => setSelected(document)} className="w-full rounded-lg border bg-background p-3 text-left">
            <div className="flex items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate text-sm font-semibold">{document.type} № {document.number}</span><span className="mt-1 block truncate text-xs text-muted-foreground">{document.counterparty} · {document.contractNo || 'Договор не указан'}</span></span><StatusPill>{document.status || 'Нет данных'}</StatusPill></div>
            <div className="mt-3 flex justify-between gap-2 text-xs"><span className="text-muted-foreground">{shortDate(document.date)}</span><b className="tabular-nums">{document.amount == null ? 'Нет данных' : money(document.amount)}</b></div>
          </button>)}</div>
        </> : <div className="p-4"><EmptyState title={sourceDocuments.length ? 'Документы по фильтрам не найдены' : 'Документы из 1С ещё не получены'}>
          {sourceDocuments.length ? 'Измените условия поиска или фильтры.' : 'Рабочий реестр содержит только полученные бухгалтерские документы.'}
        </EmptyState></div>}
      </Card>

      <WorkspaceDetailSheet open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}
        title={selected ? `${selected.type} № ${selected.number}` : 'Бухгалтерский документ'}
        description={selected ? selected.isDemo ? 'Имитация выгрузки 1С · только просмотр' : 'Документ получен из 1С · только просмотр' : undefined}
        status={selected ? { label: selected.status || 'Нет данных' } : undefined}
        amount={selected && <><p className="text-xs text-muted-foreground">Сумма</p><p className="mt-1 text-2xl font-semibold tabular-nums">{selected.amount == null ? 'Нет данных' : money(selected.amount)}</p></>}>
        {selected && <>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Реквизиты документа</h3><dl className="space-y-2 text-sm">
            {[["Тип и номер", `${selected.type} № ${selected.number}`], ["Дата", shortDate(selected.date)], ["Контрагент", selected.counterparty], ["Договор", selected.contractNo || 'Нет данных'], ["Статус", selected.status || 'Нет данных'], ["Источник", selected.isDemo ? '1С · демо' : '1С'], ["Обновлено", selected.lastUpdatedAt ? new Date(selected.lastUpdatedAt).toLocaleString('ru-RU') : 'Нет данных']].map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="shrink-0 text-muted-foreground">{label}</dt><dd className="text-right font-medium">{value}</dd></div>)}
          </dl></section>
          {selected.projectName && <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Связанный проект</h3>{selected.projectId ? <a href={`/?project=${encodeURIComponent(selected.projectId)}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">{selected.projectName}<ExternalLink size={14} /></a> : <p className="text-sm">{selected.projectName}</p>}</section>}
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Файл документа</h3>{selected.fileUrl ? <a href={selected.fileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-md border p-3 text-sm font-medium text-primary hover:bg-muted/30"><FileText size={16} />{selected.fileName || 'Открыть файл'}<ExternalLink size={14} /></a> : <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">Файл недоступен.</p>}</section>
        </>}
      </WorkspaceDetailSheet>
    </div>
  );
}
