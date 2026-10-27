import { useEffect, useMemo, useState } from 'react';
import { BadgeCheck, FileSearch, FileText, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { inPeriod, money, shortDate } from '@/lib/finance-workspace';
import type { DocumentAcceptanceStatus, PeriodRange } from '@/types/finance-workspace';
import { EmptyState, QuickFilters, SectionTitle, StatusPill, WorkspaceDetailSheet } from './WorkspacePrimitives';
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
  acceptanceStatus?: DocumentAcceptanceStatus;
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
  focus?: 'review' | null;
  focusRequestId?: number;
}

const reviewFilters = [
  { value: 'all', label: 'Все документы' },
  { value: 'review', label: 'Требуют проверки' },
];

function isUnderReview(document: AccountingDocument) {
  return /attention|error|провер|ошиб/i.test(document.status ?? '') || document.acceptanceStatus === 'review';
}

function statusTone(value?: string | null) {
  if (/signed|подпис|получ|провед/i.test(value ?? '')) return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (/attention|error|провер|ошиб/i.test(value ?? '')) return 'border-rose-200 bg-rose-50 text-rose-700';
  if (/sent|created|отправ|сформ|ожида/i.test(value ?? '')) return 'border-amber-200 bg-amber-50 text-amber-800';
  return undefined;
}

function acceptanceLabel(value?: DocumentAcceptanceStatus) {
  if (value === 'accepted') return 'Принят';
  if (value === 'not_accepted') return 'Не принят';
  if (value === 'pending') return 'Ожидает ответа';
  if (value === 'review') return 'Требует проверки';
  return 'Нет данных';
}

function acceptanceTone(value?: DocumentAcceptanceStatus) {
  if (value === 'accepted') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (value === 'not_accepted' || value === 'review') return 'border-rose-200 bg-rose-50 text-rose-700';
  if (value === 'pending') return 'border-amber-200 bg-amber-50 text-amber-800';
  return undefined;
}

export function DocumentsTab({ period, documents, focus = null, focusRequestId = 0 }: Props) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [fileFilter, setFileFilter] = useState('all');
  const [reviewFilter, setReviewFilter] = useState('all');
  const [selected, setSelected] = useState<AccountingDocument | null>(null);

  const sourceDocuments = useMemo<AccountingDocument[]>(() => documents?.length ? documents : demoDocuments.map((document) => ({
    id: document.id,
    type: document.type,
    number: document.number,
    date: document.date,
    counterparty: document.counterparty,
    contractNo: document.contractNo,
    amount: document.amount,
    status: documentStatusLabels[document.status],
    acceptanceStatus: document.acceptanceStatus,
    lastUpdatedAt: `${document.date}T18:00:00`,
    fileName: document.fileName,
    projectName: document.projectName,
    isDemo: true,
  })), [documents]);

  useEffect(() => {
    if (focus === 'review') setReviewFilter('review');
  }, [focus, focusRequestId]);

  const rows = useMemo(() => sourceDocuments.filter((document) => {
    const text = `${document.number} ${document.type} ${document.counterparty} ${document.contractNo ?? ''} ${document.projectName ?? ''}`.toLocaleLowerCase('ru-RU');
    return inPeriod(document.date, period)
      && (!query || text.includes(query.trim().toLocaleLowerCase('ru-RU')))
      && (type === 'all' || document.type === type)
      && (fileFilter === 'all' || (fileFilter === 'available' ? Boolean(document.fileUrl) : !document.fileUrl))
      && (reviewFilter === 'all' || isUnderReview(document));
  }), [sourceDocuments, period, query, type, fileFilter, reviewFilter]);
  const types = [...new Set(sourceDocuments.map((document) => document.type))];
  const resetFilters = () => { setQuery(''); setType('all'); setFileFilter('all'); setReviewFilter('all'); };

  return (
    <div className="space-y-3">
      <Card className="overflow-hidden shadow-sm shadow-slate-950/[0.02]">
        <div className="space-y-3 border-b border-border/70 p-3 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><SectionTitle title="Документы" count={rows.length} /><p className="mt-0.5 text-xs text-muted-foreground">1С / ЭДО · реестр, приёмка и обновления</p></div>
            <StatusPill tone="border-sky-200 bg-sky-50 text-sky-800">1С / ЭДО</StatusPill>
          </div>
          <QuickFilters options={reviewFilters} value={reviewFilter} onChange={setReviewFilter} />
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
              <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input aria-label="Поиск документов" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Номер, контрагент, договор" className="h-8 bg-card pl-8 text-sm" />
            </div>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger aria-label="Тип документа" className="h-8 w-[170px] bg-card text-sm"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">Все типы</SelectItem>{types.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={fileFilter} onValueChange={setFileFilter}>
              <SelectTrigger aria-label="Наличие файла" className="h-8 w-[170px] bg-card text-sm"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">Файл: любой</SelectItem><SelectItem value="available">Файл доступен</SelectItem><SelectItem value="missing">Файл недоступен</SelectItem></SelectContent>
            </Select>
          </div>
        </div>

        {rows.length ? <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[1120px] table-fixed text-left text-sm">
              <thead className="bg-muted/35 text-muted-foreground"><tr>
                <th className="w-[21%] px-4 py-2.5 text-xs font-medium">Документ</th><th className="w-[18%] px-3 py-2.5 text-xs font-medium">Контрагент</th><th className="w-[16%] px-3 py-2.5 text-xs font-medium">Договор</th><th className="w-[10%] px-3 py-2.5 text-xs font-medium">Дата</th><th className="w-[13%] px-3 py-2.5 text-xs font-medium">Статус</th><th className="w-[12%] px-3 py-2.5 text-xs font-medium">Приёмка</th><th className="w-[10%] px-3 py-2.5 text-xs font-medium">Обновлено</th>
              </tr></thead>
              <tbody>{rows.map((document) => <tr key={document.id} tabIndex={0} role="button" onClick={() => setSelected(document)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(document); } }} className="h-[62px] cursor-pointer border-t border-border/60 transition-colors hover:bg-muted/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
                <td className="truncate px-4 py-2.5"><span className="block truncate text-sm font-semibold">{document.type} № {document.number}</span><span className={`mt-0.5 inline-flex items-center gap-1 text-xs ${document.fileUrl ? 'text-emerald-700' : 'text-muted-foreground'}`}><FileText size={12} />{document.fileUrl ? 'Файл доступен' : 'Файл недоступен'}</span></td>
                <td className="truncate px-3 py-2.5 text-sm">{document.counterparty}</td><td className="truncate px-3 py-2.5 text-sm">{document.contractNo || '—'}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-xs text-muted-foreground">{shortDate(document.date)}</td>
                <td className="px-3 py-2.5"><StatusPill tone={statusTone(document.status)}>{document.status || 'Нет данных'}</StatusPill></td>
                <td className="px-3 py-2.5"><StatusPill tone={acceptanceTone(document.acceptanceStatus)}>{acceptanceLabel(document.acceptanceStatus)}</StatusPill></td>
                <td className="whitespace-nowrap px-3 py-2.5 text-xs text-muted-foreground">{document.lastUpdatedAt ? shortDate(document.lastUpdatedAt.slice(0, 10)) : '—'}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="space-y-2 p-2 md:hidden">{rows.map((document) => <button key={document.id} type="button" onClick={() => setSelected(document)} className="w-full rounded-xl border border-border/70 bg-background p-3 text-left">
            <div className="flex items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate text-sm font-semibold">{document.type} № {document.number}</span><span className="mt-1 block truncate text-xs text-muted-foreground">{document.counterparty} · {document.contractNo || 'Договор не указан'}</span></span><StatusPill tone={statusTone(document.status)}>{document.status || 'Нет данных'}</StatusPill></div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs"><span className="text-muted-foreground">{shortDate(document.date)} · обновлено {document.lastUpdatedAt ? shortDate(document.lastUpdatedAt.slice(0, 10)) : '—'}</span><StatusPill tone={acceptanceTone(document.acceptanceStatus)}>{acceptanceLabel(document.acceptanceStatus)}</StatusPill></div>
            <span className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground"><FileText size={12} />{document.fileUrl ? 'Файл доступен' : 'Файл недоступен'}</span>
          </button>)}</div>
        </> : <div className="p-3 sm:p-4"><EmptyState title="Документы по фильтру не найдены" compact icon={FileSearch} action={<Button variant="outline" size="sm" className="h-8" onClick={resetFilters}>Сбросить фильтры</Button>}>Измените запрос или параметры реестра.</EmptyState></div>}
      </Card>

      <WorkspaceDetailSheet open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}
        title={selected ? `${selected.type} № ${selected.number}` : 'Документ'}
        description={selected ? 'Документ 1С / ЭДО · только просмотр' : undefined}
        status={selected ? { label: selected.status || 'Нет данных', tone: statusTone(selected.status) } : undefined}
        amount={selected && <><p className="text-xs text-muted-foreground">Сумма документа</p><p className="mt-1 text-2xl font-semibold tabular-nums">{selected.amount == null ? '—' : money(selected.amount)}</p></>}>
        {selected && <>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Реквизиты</h3><dl className="space-y-2 text-sm">
            {[["Тип и номер", `${selected.type} № ${selected.number}`], ["Дата", shortDate(selected.date)], ["Контрагент", selected.counterparty], ["Договор", selected.contractNo || '—'], ["Статус", selected.status || 'Нет данных'], ["Приёмка", acceptanceLabel(selected.acceptanceStatus)], ["Источник", '1С / ЭДО'], ["Обновлено", selected.lastUpdatedAt ? new Date(selected.lastUpdatedAt).toLocaleString('ru-RU') : '—']].map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="shrink-0 text-muted-foreground">{label}</dt><dd className="text-right font-medium">{value}</dd></div>)}
          </dl></section>
          {selected.projectName && <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Связанный проект</h3>{selected.projectId ? <a href={`/?project=${encodeURIComponent(selected.projectId)}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">{selected.projectName}<BadgeCheck size={14} /></a> : <p className="text-sm">{selected.projectName}</p>}</section>}
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Файл документа</h3>{selected.fileUrl ? <a href={selected.fileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-md border p-3 text-sm font-medium text-primary hover:bg-muted/30"><FileText size={16} />{selected.fileName || 'Открыть файл'}<BadgeCheck size={14} /></a> : <p className="rounded-md border border-dashed bg-muted/15 p-3 text-sm text-muted-foreground">Файл недоступен</p>}</section>
        </>}
      </WorkspaceDetailSheet>
    </div>
  );
}
