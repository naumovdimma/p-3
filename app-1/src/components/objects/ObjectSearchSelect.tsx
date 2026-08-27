// Единый селектор объектов (Паспортов объекта) для форм создания
// проектов и договоров ТО. Поиск по адресу / заказчику / ИНН / номеру ТУ,
// множественный выбор чипами и создание нового объекта «на лету».

import { useEffect, useMemo, useState } from 'react';
import { Building2, Plus, X, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { objectsApi, subscribeObjects } from '@/services/object-passports';
import { OBJECT_STATUS_LABELS, type ObjectPassport } from '@/types/object-passport';

const OBJECT_TYPES = ['Жилой', 'Коммерческий', 'Промышленный', 'Социальный', 'Другое'];
const SYSTEM_BADGES = ['АПС', 'СОУЭ', 'Видеонаблюдение', 'СКУД', 'ОС', 'АПУ', 'РСПИ', 'Каналы связи'];

interface Props {
  /** Выбранные id паспортов объекта */
  value: string[];
  onChange: (ids: string[]) => void;
  /** Разрешить несколько объектов (по умолчанию — да) */
  multiple?: boolean;
  placeholder?: string;
  className?: string;
}

function matches(o: ObjectPassport, q: string): boolean {
  if (!q) return true;
  const needle = q.toLowerCase();
  return [o.address, o.client_name, o.client_inn, o.tu_number]
    .some(v => (v || '').toLowerCase().includes(needle));
}

export function ObjectSearchSelect({
  value, onChange, multiple = true, placeholder = 'Найти объект по адресу, заказчику, ИНН или ТУ', className,
}: Props) {
  const [objects, setObjects] = useState<ObjectPassport[]>(objectsApi.list());
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    void objectsApi.refresh();
    return subscribeObjects(() => setObjects([...objectsApi.list()]));
  }, []);

  const selected = useMemo(
    () => value.map(id => objects.find(o => o.id === id)).filter(Boolean) as ObjectPassport[],
    [value, objects],
  );

  const results = useMemo(
    () => objects.filter(o => matches(o, query.trim())).slice(0, 30),
    [objects, query],
  );

  const toggle = (id: string) => {
    if (multiple) {
      onChange(value.includes(id) ? value.filter(v => v !== id) : [...value, id]);
    } else {
      onChange(value.includes(id) ? [] : [id]);
      setOpen(false);
    }
  };

  const handleCreated = (obj: ObjectPassport) => {
    setCreateOpen(false);
    setQuery('');
    onChange(multiple ? [...value.filter(v => v !== obj.id), obj.id] : [obj.id]);
    setOpen(false);
  };

  return (
    <div className={cn('space-y-2', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" className="w-full justify-start font-normal text-muted-foreground h-9">
            <Search size={14} className="mr-2 shrink-0" />
            <span className="truncate">
              {selected.length > 0
                ? `Выбрано объектов: ${selected.length}`
                : placeholder}
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="p-0 w-[min(520px,90vw)]">
          <div className="p-2 border-b border-border">
            <Input
              autoFocus
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Адрес, заказчик, ИНН, № ТУ"
              className="h-9"
            />
          </div>
          <div className="max-h-[260px] overflow-y-auto scrollbar-thin">
            {results.length === 0 && (
              <p className="px-3 py-3 text-sm text-muted-foreground">
                Объекты не найдены в реестре
              </p>
            )}
            {results.map(o => (
              <button
                key={o.id}
                type="button"
                onClick={() => toggle(o.id)}
                className={cn(
                  'w-full text-left px-3 py-2 flex items-start gap-2 hover:bg-muted/60 transition-colors',
                  value.includes(o.id) && 'bg-primary/10',
                )}
              >
                <Building2 size={14} className="mt-0.5 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium truncate">
                    {o.address} {o.client_name ? `— ${o.client_name}` : ''}
                  </span>
                  <span className="block text-xs text-muted-foreground truncate">
                    Статус: {OBJECT_STATUS_LABELS[o.status]}
                    {o.client_inn ? ` · ИНН ${o.client_inn}` : ''}
                    {o.tu_number ? ` · ТУ ${o.tu_number}` : ''}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <div className="border-t border-border p-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="w-full justify-start"
              onClick={() => setCreateOpen(true)}
            >
              <Plus size={14} className="mr-1.5" />
              {query.trim()
                ? `Создать новый объект: «${query.trim()}»`
                : 'Создать новый объект'}
            </Button>
          </div>
        </PopoverContent>
      </Popover>

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map(o => (
            <Badge key={o.id} variant="secondary" className="gap-1.5 py-1 pl-2 pr-1 text-sm font-normal">
              <Building2 size={12} />
              <span className="max-w-[220px] truncate">{o.address}</span>
              <button
                type="button"
                className="rounded p-0.5 hover:bg-background/60"
                onClick={() => onChange(value.filter(v => v !== o.id))}
                aria-label="Убрать объект"
              >
                <X size={12} />
              </button>
            </Badge>
          ))}
        </div>
      )}

      <QuickCreateObjectDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        initialAddress={query.trim()}
        onCreated={handleCreated}
      />
    </div>
  );
}

// ── Быстрое создание паспорта объекта ────────────────────────────────────
function QuickCreateObjectDialog({
  open, onOpenChange, initialAddress, onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initialAddress: string;
  onCreated: (obj: ObjectPassport) => void;
}) {
  const [address, setAddress] = useState(initialAddress);
  const [clientName, setClientName] = useState('');
  const [contact, setContact] = useState('');
  const [objectType, setObjectType] = useState('');
  const [systems, setSystems] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (open) setAddress(initialAddress); }, [open, initialAddress]);

  const submit = async () => {
    if (!address.trim()) { toast.error('Укажите адрес объекта'); return; }
    setSaving(true);
    try {
      const notes = [
        objectType ? `Тип объекта: ${objectType}` : '',
        systems.length ? `Системы: ${systems.join(', ')}` : '',
      ].filter(Boolean).join('\n');
      const obj = await objectsApi.create({
        address: address.trim(),
        client_name: clientName.trim() || undefined,
        contacts_on_site: contact.trim()
          ? [{ id: `c_${Date.now()}`, name: contact.trim() }]
          : [],
        notes: notes || undefined,
      });
      toast.success('Паспорт объекта создан');
      setClientName(''); setContact(''); setObjectType(''); setSystems([]);
      onCreated(obj);
    } catch {
      toast.error('Не удалось создать паспорт объекта');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="typo-h2">Новый объект</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label className="typo-descriptor">Адрес *</Label>
            <Input value={address} onChange={e => setAddress(e.target.value)} placeholder="г. Москва, ул. ..." />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="typo-descriptor">Заказчик</Label>
              <Input value={clientName} onChange={e => setClientName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="typo-descriptor">Контактное лицо</Label>
              <Input value={contact} onChange={e => setContact(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="typo-descriptor">Тип объекта</Label>
            <div className="flex flex-wrap gap-1.5">
              {OBJECT_TYPES.map(t => (
                <Badge
                  key={t}
                  variant={objectType === t ? 'default' : 'outline'}
                  className="cursor-pointer select-none px-2.5 py-1 text-sm font-normal"
                  onClick={() => setObjectType(objectType === t ? '' : t)}
                >
                  {t}
                </Badge>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="typo-descriptor">Системы на объекте</Label>
            <div className="flex flex-wrap gap-1.5">
              {SYSTEM_BADGES.map(s => (
                <Badge
                  key={s}
                  variant={systems.includes(s) ? 'default' : 'outline'}
                  className="cursor-pointer select-none px-2.5 py-1 text-sm font-normal"
                  onClick={() => setSystems(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s])}
                >
                  {s}
                </Badge>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Отмена</Button>
          <Button onClick={submit} disabled={saving}>Создать и выбрать</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
