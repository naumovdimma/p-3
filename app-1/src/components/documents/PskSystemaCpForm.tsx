import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Plus, Trash2, FileDown } from 'lucide-react';
import { generatePskSystemaCpPdf, type PskSystemaCpLine } from '@/services/psk-systema-cp-pdf-generator';

const initialLine: PskSystemaCpLine = { address: '', name: '', term: '40 р.дн.', quantity: 1, unit: 'комплект', price: 0 };
const today = new Date().toLocaleDateString('ru-RU');

export function PskSystemaCpForm({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [outgoingNumber, setOutgoingNumber] = useState('');
  const [date, setDate] = useState(today);
  const [incomingNumber, setIncomingNumber] = useState('');
  const [incomingDate, setIncomingDate] = useState('');
  const [addresses, setAddresses] = useState('');
  const [section, setSection] = useState('Разработка ПСД');
  const [validityMonths, setValidityMonths] = useState(3);
  const [lines, setLines] = useState<PskSystemaCpLine[]>([{ ...initialLine }]);
  const updateLine = (index: number, patch: Partial<PskSystemaCpLine>) => setLines((items) => items.map((item, i) => i === index ? { ...item, ...patch } : item));
  const generate = () => {
    const blob = generatePskSystemaCpPdf({ outgoingNumber, date, incomingNumber, incomingDate, addresses, section, validityMonths, lines });
    const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
    anchor.href = url; anchor.download = `КП_ПСК_СИСТЕМА_${outgoingNumber || 'без-номера'}.pdf`; anchor.click(); URL.revokeObjectURL(url); onOpenChange(false);
  };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Сформировать КП — ООО «ПСК СИСТЕМА»</DialogTitle><DialogDescription>Реквизиты и оформление зафиксированы в шаблоне.</DialogDescription></DialogHeader>
    <div className="grid grid-cols-2 gap-3"><div><Label>Исходящий номер</Label><Input value={outgoingNumber} onChange={(e) => setOutgoingNumber(e.target.value)} /></div><div><Label>Дата</Label><Input value={date} onChange={(e) => setDate(e.target.value)} /></div><div><Label>Входящий номер</Label><Input value={incomingNumber} onChange={(e) => setIncomingNumber(e.target.value)} /></div><div><Label>Дата входящего</Label><Input value={incomingDate} onChange={(e) => setIncomingDate(e.target.value)} /></div><div className="col-span-2"><Label>Адрес(а) объекта</Label><Textarea value={addresses} onChange={(e) => setAddresses(e.target.value)} /></div><div><Label>Раздел работ</Label><Input value={section} onChange={(e) => setSection(e.target.value)} /></div><div><Label>Срок действия, месяцев</Label><Input type="number" min={1} value={validityMonths} onChange={(e) => setValidityMonths(Number(e.target.value) || 1)} /></div></div>
    <div className="space-y-3"><div className="flex justify-between items-center"><h3 className="typo-section-label">Работы</h3><Button type="button" variant="outline" size="sm" onClick={() => setLines((items) => [...items, { ...initialLine }])}><Plus size={14} /> Добавить строку</Button></div>{lines.map((line, index) => <div key={index} className="grid grid-cols-12 gap-2 rounded-lg border p-3"><Input className="col-span-3" placeholder="Адрес" value={line.address} onChange={(e) => updateLine(index, { address: e.target.value })} /><Input className="col-span-3" placeholder="Наименование работ" value={line.name} onChange={(e) => updateLine(index, { name: e.target.value })} /><Input className="col-span-2" placeholder="Срок" value={line.term} onChange={(e) => updateLine(index, { term: e.target.value })} /><Input className="col-span-1" type="number" min={1} value={line.quantity} onChange={(e) => updateLine(index, { quantity: Number(e.target.value) || 1 })} /><Input className="col-span-2" type="number" min={0} placeholder="Цена" value={line.price || ''} onChange={(e) => updateLine(index, { price: Number(e.target.value) || 0 })} /><Button type="button" variant="ghost" size="icon" disabled={lines.length === 1} onClick={() => setLines((items) => items.filter((_, i) => i !== index))}><Trash2 size={15} /></Button></div>)}</div>
    <DialogFooter><Button onClick={generate} disabled={!outgoingNumber || !addresses || lines.some((line) => !line.name || line.price <= 0)}><FileDown size={15} /> Сформировать PDF</Button></DialogFooter>
  </DialogContent></Dialog>;
}
