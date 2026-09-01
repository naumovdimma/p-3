import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ContractObject } from '@/services/contract-pdf-generator';

interface Props {
  objects: ContractObject[];
  onChange: (number: string, patch: Partial<ContractObject>) => void;
  onAdd: () => void;
  onRemove: (number: string) => void;
}

export function ContractObjectsFields({ objects, onChange, onAdd, onRemove }: Props) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <div className="typo-section-label">Объекты проекта</div>
          <div className="text-xs text-muted-foreground mt-1">Номер, наименование и адрес не смешиваются между объектами.</div>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={onAdd}><Plus size={14} /> Объект</Button>
      </div>
      {objects.map((object, index) => (
        <div key={`${object.number}-${index}`} className="grid grid-cols-12 gap-2 items-end rounded-lg border border-border p-3">
          <div className="col-span-2 space-y-1">
            <Label className="typo-descriptor">Номер объекта</Label>
            <Input className="h-9 text-sm" value={object.number} onChange={(e) => onChange(object.number, { number: e.target.value })} aria-label={`Номер объекта ${index + 1}`} />
          </div>
          <div className="col-span-4 space-y-1">
            <Label className="typo-descriptor">Наименование объекта</Label>
            <Input className="h-9 text-sm" value={object.name} onChange={(e) => onChange(object.number, { name: e.target.value })} placeholder="БЦ «Северный»" />
          </div>
          <div className="col-span-5 space-y-1">
            <Label className="typo-descriptor">Адрес объекта</Label>
            <Input className="h-9 text-sm" value={object.address} onChange={(e) => onChange(object.number, { address: e.target.value })} placeholder="г. Москва, ул. Ленина, 42" />
          </div>
          <Button variant="ghost" size="icon" className="col-span-1 h-9 w-9" disabled={objects.length === 1} onClick={() => onRemove(object.number)} aria-label={`Удалить объект ${index + 1}`}><Trash2 size={14} className="text-muted-foreground" /></Button>
        </div>
      ))}
    </div>
  );
}
