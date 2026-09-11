import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { objectsApi } from '@/services/object-passports';
import { searchContacts, type ContactSuggestion } from '@/services/contacts-data';
import { updateLead } from '@/services/leads-data';
import type { ObjectPassport } from '@/types/object-passport';
import { Building2, MapPin } from 'lucide-react';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (obj: ObjectPassport) => void;
}

export function NewObjectModal({ open, onOpenChange, onCreated }: Props) {
  const [address, setAddress] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientInn, setClientInn] = useState('');
  const [objectCode, setObjectCode] = useState('');
  const [saving, setSaving] = useState(false);

  const [suggestions, setSuggestions] = useState<ContactSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [picked, setPicked] = useState(false);
  const [pickedContact, setPickedContact] = useState<ContactSuggestion | null>(null);

  // Совпадения по заказчику: контакты из базы (лиды/проекты/контакты) + существующие паспорта
  useEffect(() => {
    if (picked || clientName.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    setShowSuggestions(true);
    const timer = setTimeout(async () => {
      const remote = await searchContacts(clientName.trim());
      const q = clientName.trim().toLowerCase();
      const local: ContactSuggestion[] = objectsApi
        .list()
        .filter((o) => (o.client_name || '').toLowerCase().includes(q))
        .map((o) => ({
          id: `obj_${o.id}`,
          name: o.client_name || '',
          address: o.address,
          inn: o.client_inn,
          source: 'contact' as const,
        }));
      const merged: ContactSuggestion[] = [];
      const seen = new Set<string>();
      for (const c of [...local, ...remote]) {
        const key = `${c.name.toLowerCase()}|${c.inn || ''}`;
        if (!c.name || seen.has(key)) continue;
        seen.add(key);
        merged.push(c);
      }
      setSuggestions(merged.slice(0, 8));
    }, 300);
    return () => clearTimeout(timer);
  }, [clientName, picked, open]);

  const pick = (c: ContactSuggestion) => {
    setClientName(c.name);
    if (c.inn) setClientInn(c.inn);
    if (!address.trim() && c.address) setAddress(c.address);
    setPicked(true);
    setPickedContact(c);
    setShowSuggestions(false);
  };

  const reset = () => {
    setAddress(''); setObjectCode(''); setClientName(''); setClientInn('');
    setSuggestions([]); setPicked(false); setShowSuggestions(false);
    setPickedContact(null);
  };

  const submit = async () => {
    if (!address.trim()) { toast.error('Укажите адрес объекта'); return; }
    setSaving(true);
    try {
      const obj = await objectsApi.create({
        address: address.trim(),
        object_code: objectCode.trim() || undefined,
        client_name: clientName.trim() || undefined,
        client_inn: clientInn.trim() || undefined,
      });
      // Заказчик выбран из лида — связываем лид с паспортом объекта
      if (pickedContact?.source === 'lead') {
        try {
          await updateLead(pickedContact.id, { object_id: obj.id });
        } catch {
          console.warn('[NewObjectModal] Не удалось связать лид с объектом');
        }
      }
      toast.success('Паспорт объекта создан');
      onCreated?.(obj);
      onOpenChange(false);
      reset();
    } catch {
      toast.error('Не удалось создать паспорт объекта');
    } finally {
      setSaving(false);
    }
  };

  const visibleSuggestions = useMemo(
    () => (showSuggestions && !picked ? suggestions : []),
    [showSuggestions, picked, suggestions],
  );

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) reset(); onOpenChange(v); }}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="typo-h2">Новый объект</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label className="typo-descriptor">ID объекта</Label>
            <Input value={objectCode} onChange={e => setObjectCode(e.target.value)} placeholder="Например, OBJ-001" />
          </div>
          <div className="space-y-1.5">
            <Label className="typo-descriptor">Адрес объекта *</Label>
            <Input value={address} onChange={e => setAddress(e.target.value)} placeholder="г. Москва, ул. ..." />
          </div>
          <div className="space-y-1.5 relative">
            <Label className="typo-descriptor">Заказчик</Label>
            <Input
              value={clientName}
              onChange={e => { setClientName(e.target.value); setPicked(false); }}
              placeholder="Начните вводить название"
              autoComplete="off"
            />
            {visibleSuggestions.length > 0 && (
              <div className="absolute z-50 left-0 right-0 top-full mt-1 rounded-lg border border-border bg-popover shadow-lg max-h-[240px] overflow-auto">
                {visibleSuggestions.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => pick(c)}
                    className="w-full text-left px-3 py-2 hover:bg-muted/60 transition-colors flex items-start gap-2"
                  >
                    <Building2 size={14} className="text-muted-foreground mt-0.5 shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium truncate">{c.name}</span>
                      <span className="block text-xs text-muted-foreground truncate">
                        {c.inn ? `ИНН ${c.inn}` : 'ИНН не указан'}
                        {c.address ? ` · ${c.address}` : ''}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            <Label className="typo-descriptor">ИНН</Label>
            <Input value={clientInn} onChange={e => setClientInn(e.target.value)} />
          </div>
          {picked && (
            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
              <MapPin size={12} /> Данные подставлены из базы — можно скорректировать вручную.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Отмена</Button>
          <Button onClick={submit} disabled={saving}>Создать</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
