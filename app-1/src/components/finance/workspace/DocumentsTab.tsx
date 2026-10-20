import { useMemo, useState } from 'react';
import { Eye, FileText, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { demoDocuments } from '@/services/finance-workspace-demo';
import { documentStatusLabels, inPeriod, money, pillTone, shortDate } from '@/lib/finance-workspace';
import type { DemoDocument, PeriodRange } from '@/types/finance-workspace';
import { EmptyState, SectionTitle, StatusPill } from './WorkspacePrimitives';

export function DocumentsTab({ period }: { period: PeriodRange }) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState<DemoDocument | null>(null);
  const [preview, setPreview] = useState<DemoDocument | null>(null);

  const rows = useMemo(() => demoDocuments.filter((doc) => {
    const search = `${doc.number} ${doc.counterparty} ${doc.contractNo} ${doc.projectName}`.toLowerCase();
    return inPeriod(doc.date, period) && (!query || search.includes(query.toLowerCase()))
      && (type === 'all' || doc.type === type) && (status === 'all' || doc.status === status);
  }), [period, query, type, status]);

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="space-y-3 border-b p-3"><SectionTitle title="Реестр бухгалтерских документов" count={rows.length} />
          <div className="flex flex-wrap gap-2"><div className="relative min-w-[220px] flex-1 sm:max-w-sm"><Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Номер, контрагент, договор" className="h-9 pl-8 text-xs" /></div>
            <Select value={type} onValueChange={setType}><SelectTrigger className="h-9 w-[180px] text-xs"><SelectValue placeholder="Тип документа" /></SelectTrigger><SelectContent><SelectItem value="all">Все типы</SelectItem>{[...new Set(demoDocuments.map((doc) => doc.type))].map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select>
            <Select value={status} onValueChange={setStatus}><SelectTrigger className="h-9 w-[190px] text-xs"><SelectValue placeholder="Статус" /></SelectTrigger><SelectContent><SelectItem value="all">Все статусы</SelectItem>{Object.entries(documentStatusLabels).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent></Select>
          </div>
        </div>
        {rows.length ? <>
          <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[850px] text-left text-xs"><thead className="bg-muted/60 text-muted-foreground"><tr>{['Номер', 'Тип', 'Дата', 'Контрагент', 'Договор', 'Сумма', 'Статус', 'Источник', ''].map((label) => <th key={label} className="px-3 py-2.5 font-medium">{label}</th>)}</tr></thead><tbody>{rows.map((doc) => <tr key={doc.id} tabIndex={0} role="button" onClick={() => setSelected(doc)} onKeyDown={(event) => { if (event.key === 'Enter') setSelected(doc); }} className="cursor-pointer border-t hover:bg-muted/30"><td className="px-3 py-3 font-medium">{doc.number}</td><td className="px-3 py-3">{doc.type}</td><td className="whitespace-nowrap px-3 py-3">{shortDate(doc.date)}</td><td className="px-3 py-3">{doc.counterparty}</td><td className="px-3 py-3">{doc.contractNo}</td><td className="px-3 py-3 font-semibold tabular-nums">{money(doc.amount)}</td><td className="px-3 py-3"><StatusPill tone={pillTone(doc.status)}>{documentStatusLabels[doc.status]}</StatusPill></td><td className="px-3 py-3 text-muted-foreground">Демо</td><td className="px-3 py-3"><Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={(event) => { event.stopPropagation(); setSelected(doc); }}><Eye size={13} />Детали</Button></td></tr>)}</tbody></table></div>
          <div className="space-y-2 p-2 md:hidden">{rows.map((doc) => <button key={doc.id} type="button" onClick={() => setSelected(doc)} className="w-full rounded-lg border bg-background p-3 text-left"><div className="flex items-start justify-between gap-2"><div><p className="text-sm font-semibold">{doc.type} {doc.number}</p><p className="mt-1 text-xs text-muted-foreground">{doc.counterparty} · {doc.contractNo}</p></div><StatusPill tone={pillTone(doc.status)}>{documentStatusLabels[doc.status]}</StatusPill></div><div className="mt-3 flex justify-between gap-2 text-xs"><span className="text-muted-foreground">{shortDate(doc.date)} · Демо</span><b className="tabular-nums">{money(doc.amount)}</b></div></button>)}</div>
        </>
          : <div className="p-4"><EmptyState title="Документы по фильтрам не найдены">Фактические документы ещё не синхронизированы. Здесь показаны только примеры.</EmptyState></div>}
      </Card>

      <Sheet open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <SheetContent className="w-[min(440px,92vw)] overflow-y-auto">
          {selected && <><SheetHeader className="pr-8 text-left"><SheetTitle>{selected.type} {selected.number}</SheetTitle><SheetDescription>Демонстрационная карточка документа · источник: демо</SheetDescription></SheetHeader>
            <div className="mt-6 space-y-5"><dl className="space-y-3 text-xs">{[["Дата", shortDate(selected.date)], ["Контрагент", selected.counterparty], ["Договор", selected.contractNo], ["Проект", selected.projectName], ["Сумма", money(selected.amount)], ["Статус", documentStatusLabels[selected.status]], ["Источник", 'Демо (не 1С)']].map(([key, value]) => <div key={key} className="flex justify-between gap-4 border-b pb-2"><dt className="text-muted-foreground">{key}</dt><dd className="text-right font-medium">{value}</dd></div>)}</dl>
              <section><h3 className="mb-2 text-xs font-semibold">Файл / макет</h3>{selected.fileName ? <div className="rounded-md border p-3"><div className="flex items-center gap-2 text-xs"><FileText size={16} className="text-primary" /><span className="min-w-0 flex-1 truncate">{selected.fileName}</span><span className="text-muted-foreground">макет</span></div><Button variant="outline" size="sm" className="mt-3 h-8 w-full" onClick={() => setPreview(selected)}>Открыть демонстрационный макет</Button></div> : <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">Файл к этой демонстрационной записи не приложен.</p>}</section>
              <section><h3 className="mb-2 text-xs font-semibold">История действий</h3><div className="rounded-md bg-muted/40 p-3 text-xs text-muted-foreground">Создана тестовая запись. Реальные операции с 1С не выполнялись.</div></section>
            </div>
          </>}
        </SheetContent>
      </Sheet>

      <Dialog open={!!preview} onOpenChange={(open) => { if (!open) setPreview(null); }}><DialogContent className="sm:max-w-2xl"><DialogHeader><DialogTitle>Предпросмотр · {preview?.fileName}</DialogTitle><DialogDescription>Макет для оценки интерфейса. Не является бухгалтерским документом и не имеет юридической силы.</DialogDescription></DialogHeader>{preview && <div className="min-h-64 rounded-md border bg-white p-6 text-slate-900"><div className="border-b pb-4 text-center"><p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">Демонстрационный образец</p><h2 className="mt-2 text-lg font-semibold">{preview.type} № {preview.number}</h2><p className="mt-1 text-xs text-slate-500">от {shortDate(preview.date)}</p></div><div className="mt-5 grid grid-cols-2 gap-4 text-xs"><div><p className="text-slate-500">Поставщик / получатель</p><p className="mt-1 font-medium">{preview.counterparty}</p></div><div><p className="text-slate-500">Договор</p><p className="mt-1 font-medium">{preview.contractNo}</p></div><div><p className="text-slate-500">Проект</p><p className="mt-1 font-medium">{preview.projectName}</p></div><div><p className="text-slate-500">Сумма · тестовое значение</p><p className="mt-1 font-semibold">{money(preview.amount)}</p></div></div><div className="mt-6 rounded bg-amber-50 px-3 py-2 text-center text-[11px] font-medium text-amber-800">Образец интерфейса · не сформирован в 1С · не использовать для расчётов</div></div>}</DialogContent></Dialog>
    </div>
  );
}
