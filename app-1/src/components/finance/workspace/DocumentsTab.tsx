import { useEffect, useMemo, useState } from 'react';
import { FileText, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { demoDocuments } from '@/services/finance-workspace-demo';
import { documentStatusLabels, inPeriod, money, pillTone, shortDate } from '@/lib/finance-workspace';
import type { DemoDocument, DocumentStatus, PeriodRange } from '@/types/finance-workspace';
import { EmptyState, QuickFilters, SectionTitle, StatusPill, WorkspaceDetailSheet } from './WorkspacePrimitives';

type Category = 'all' | 'attention' | 'signing' | 'completed';
const categoryOptions = [
  { value: 'all', label: 'Все документы' },
  { value: 'attention', label: 'Требуют внимания' },
  { value: 'signing', label: 'Ожидают подписания' },
  { value: 'completed', label: 'Завершённые' },
];
const isAttention = (status: DocumentStatus) => status === 'attention' || status === 'error';
const isSigning = (status: DocumentStatus) => status === 'created' || status === 'sent';

export function DocumentsTab({ period, focus = false, focusRequestId = 0 }: { period: PeriodRange; focus?: boolean; focusRequestId?: number }) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [category, setCategory] = useState<Category>('all');
  const [selected, setSelected] = useState<DemoDocument | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => { if (focus) setCategory('attention'); }, [focus, focusRequestId]);
  useEffect(() => { setPreviewOpen(false); }, [selected]);

  const rows = useMemo(() => demoDocuments.filter((doc) => {
    const search = `${doc.number} ${doc.type} ${doc.counterparty} ${doc.contractNo} ${doc.projectName}`.toLowerCase();
    const matchesCategory = category === 'all' || (category === 'attention' && isAttention(doc.status))
      || (category === 'signing' && isSigning(doc.status)) || (category === 'completed' && doc.status === 'signed');
    return inPeriod(doc.date, period) && (!query || search.includes(query.toLowerCase()))
      && (type === 'all' || doc.type === type) && matchesCategory;
  }), [period, query, type, category]);

  return (
    <div className="space-y-3">
      <Card className="overflow-hidden">
        <div className="space-y-3 border-b p-3">
          <SectionTitle title="Документы" count={rows.length} />
          <QuickFilters options={categoryOptions} value={category} onChange={(value) => setCategory(value as Category)} />
          <div className="flex flex-wrap gap-2 rounded-md bg-muted/20 p-2">
            <div className="relative min-w-[220px] flex-1 sm:max-w-sm"><Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Номер, контрагент, договор" className="h-8 bg-card pl-8 text-xs" /></div>
            <Select value={type} onValueChange={setType}><SelectTrigger aria-label="Тип документа" className="h-8 w-[180px] bg-card text-xs"><SelectValue placeholder="Тип документа" /></SelectTrigger><SelectContent><SelectItem value="all">Все типы</SelectItem>{[...new Set(demoDocuments.map((doc) => doc.type))].map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select>
          </div>
        </div>
        {rows.length ? <>
          <div className="hidden md:block"><table className="w-full table-fixed text-left text-xs">
            <thead className="bg-muted/60 text-muted-foreground"><tr>
              <th className="w-[23%] px-3 py-2.5 font-medium">Документ</th><th className="w-[19%] px-3 py-2.5 font-medium">Контрагент</th><th className="w-[19%] px-3 py-2.5 font-medium">Договор</th><th className="w-[120px] px-3 py-2.5 text-right font-medium">Сумма</th><th className="w-[110px] px-3 py-2.5 font-medium">Дата</th><th className="w-[150px] px-3 py-2.5 font-medium">Статус</th>
            </tr></thead>
            <tbody>{rows.map((doc) => <tr key={doc.id} tabIndex={0} role="button" onClick={() => setSelected(doc)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setSelected(doc); }} className="h-12 cursor-pointer border-t hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
              <td className="truncate px-3 py-2.5"><span className="block truncate font-medium">{doc.type} № {doc.number}</span><span className="block truncate text-[10px] text-muted-foreground">{doc.projectName}</span></td>
              <td className="truncate px-3 py-2.5">{doc.counterparty}</td><td className="truncate px-3 py-2.5">{doc.contractNo}</td><td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums">{money(doc.amount)}</td><td className="whitespace-nowrap px-3 py-2.5">{shortDate(doc.date)}</td><td className="px-3 py-2.5"><StatusPill tone={pillTone(doc.status)}>{documentStatusLabels[doc.status]}</StatusPill></td>
            </tr>)}</tbody>
          </table></div>
          <div className="space-y-2 p-2 md:hidden">{rows.map((doc) => <button key={doc.id} type="button" onClick={() => setSelected(doc)} className="w-full rounded-lg border bg-background p-3 text-left"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-sm font-semibold">{doc.type} № {doc.number}</p><p className="mt-1 truncate text-xs text-muted-foreground">{doc.counterparty} · {doc.contractNo}</p></div><StatusPill tone={pillTone(doc.status)}>{documentStatusLabels[doc.status]}</StatusPill></div><div className="mt-3 flex justify-between gap-2 text-xs"><span className="text-muted-foreground">{shortDate(doc.date)}</span><b className="tabular-nums">{money(doc.amount)}</b></div></button>)}</div>
        </> : <div className="p-4"><EmptyState title="Документы по выбранным условиям не найдены">Доступны только демонстрационные записи; фактические документы пока не синхронизированы.</EmptyState></div>}
      </Card>

      <WorkspaceDetailSheet open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}
        title={selected ? `${selected.type} № ${selected.number}` : 'Документ'}
        description={selected ? 'Демонстрационная запись · не является бухгалтерским документом' : undefined}
        status={selected ? { label: documentStatusLabels[selected.status], tone: pillTone(selected.status) } : undefined}
        amount={selected && <><p className="text-[11px] text-muted-foreground">Сумма · демонстрационное значение</p><p className="mt-1 text-2xl font-semibold tabular-nums">{money(selected.amount)}</p></>}>
        {selected && <>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Основные сведения</h3><dl className="space-y-2 text-xs">{[["Контрагент", selected.counterparty], ["Договор", selected.contractNo], ["Проект", selected.projectName], ["Дата", shortDate(selected.date)], ["Источник", selected.source]].map(([key, value]) => <div key={key} className="flex justify-between gap-4"><dt className="shrink-0 text-muted-foreground">{key}</dt><dd className="text-right font-medium">{value}</dd></div>)}</dl></section>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Закрытие и файл</h3><div className="rounded-md border p-3">
            <p className="text-xs">{selected.contractNo.startsWith('ТО-') ? `Связанное ежемесячное закрытие · ${selected.contractNo}` : `Договор · ${selected.contractNo}`}</p>
            {selected.fileName ? <div className="mt-3 flex items-center gap-2 text-xs"><FileText size={16} className="shrink-0 text-primary" /><span className="min-w-0 flex-1 truncate">{selected.fileName}</span></div> : <p className="mt-2 text-xs text-muted-foreground">Файл к этой демонстрационной записи не приложен.</p>}
            {selected.fileName && <Button variant="outline" size="sm" className="mt-3 h-8 w-full" onClick={() => setPreviewOpen((open) => !open)}>{previewOpen ? 'Скрыть макет' : 'Показать макет'}</Button>}
            {previewOpen && selected.fileName && <div className="mt-3 rounded-md border bg-white p-4 text-slate-900"><div className="border-b pb-3 text-center"><p className="text-[9px] uppercase tracking-[0.15em] text-slate-500">Демонстрационный образец</p><h4 className="mt-1 text-sm font-semibold">{selected.type} № {selected.number}</h4><p className="mt-1 text-[10px] text-slate-500">от {shortDate(selected.date)}</p></div><div className="mt-3 space-y-2 text-[11px]"><p>{selected.counterparty}</p><p>Договор: {selected.contractNo}</p><p>Проект: {selected.projectName}</p><p className="font-semibold">{money(selected.amount)}</p></div><p className="mt-3 rounded bg-amber-50 p-2 text-center text-[10px] text-amber-800">Макет · не сформирован в 1С · не использовать для расчётов</p></div>}
          </div></section>
          <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">История формирования и подписания</h3><div className="rounded-md bg-muted/40 p-3 text-xs text-muted-foreground">Демонстрационная запись. Реальные документы не создавались и не отправлялись.</div></section>
        </>}
      </WorkspaceDetailSheet>
    </div>
  );
}
