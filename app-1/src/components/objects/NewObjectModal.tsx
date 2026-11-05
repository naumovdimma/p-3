import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { objectsApi } from '@/services/object-passports';
import { updateLead } from '@/services/leads-data';
import type { ObjectPassport } from '@/types/object-passport';
import { Info } from 'lucide-react';
import { EntityCombobox, type ComboboxOption } from '@/components/objects/EntityCombobox';
import {
  loadContactDirectory,
  sortContactsForCustomer,
  type ContactDirectory,
} from '@/services/contact-directory';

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

  const [customer, setCustomer] = useState<ComboboxOption | null>(null);
  const [directory, setDirectory] = useState<ContactDirectory>({ customers: [], contacts: [] });
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactOption, setContactOption] = useState<ComboboxOption | null>(null);
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setDirectoryLoading(true);
    loadContactDirectory()
      .then((data) => { if (!cancelled) setDirectory(data); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setDirectoryLoading(false); });
    return () => { cancelled = true; };
  }, [open]);

  const contactOptions = useMemo(
    () => sortContactsForCustomer(directory.contacts, clientName),
    [directory.contacts, clientName],
  );

  const reset = () => {
    setAddress(''); setObjectCode(''); setClientName(''); setClientInn('');
    setCustomer(null); setContactName(''); setContactOption(null);
    setContactPhone(''); setContactEmail('');
  };

  const submit = async () => {
    if (!address.trim()) { toast.error('Укажите адрес объекта'); return; }
    setSaving(true);
    try {
      const obj = await objectsApi.create({
        address: address.trim(),
        object_code: objectCode.trim() || undefined,
        client_id: customer?.kind === 'lead' ? customer.sourceId : undefined,
        client_name: clientName.trim() || undefined,
        client_inn: clientInn.trim() || undefined,
        contacts_on_site: contactName.trim()
          ? [{
              id: contactOption?.sourceId ? `c_${contactOption.sourceId}` : `c_${Date.now()}`,
              name: contactName.trim(),
              phone: contactPhone.trim() || undefined,
              email: contactEmail.trim() || undefined,
            }]
          : [],
      });
      // Заказчик выбран из лида — связываем лид с паспортом объекта
      if (customer?.kind === 'lead' && customer.sourceId) {
        try {
          await updateLead(customer.sourceId, { object_id: obj.id });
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

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) reset(); onOpenChange(v); }}>
      <DialogContent className="sm:max-w-[480px] max-h-[90vh] overflow-y-auto">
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
          <div className="grid grid-cols-[1fr_150px] gap-3">
            <div className="space-y-1.5">
              <Label className="typo-descriptor">Заказчик</Label>
              <EntityCombobox
                value={clientName}
                onChange={(value) => { setClientName(value); setCustomer(null); }}
                onSelect={(option) => {
                  setCustomer(option);
                  setClientName(option.label);
                  if (option.inn) setClientInn(option.inn);
                }}
                options={directory.customers}
                loading={directoryLoading}
                placeholder="Начните вводить название"
                createLabel="Создать нового заказчика"
                onCreate={(query) => {
                  setCustomer(null);
                  setClientName(query);
                  toast.info('Заказчик будет создан вместе с объектом', {
                    description: query ? `Новая запись: «${query}»` : 'Введите название заказчика в поле.',
                  });
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="typo-descriptor">ИНН</Label>
              <Input value={clientInn} onChange={e => setClientInn(e.target.value)} inputMode="numeric" />
            </div>
          </div>
          {clientName.trim() && !customer && (
            <p className="text-xs text-muted-foreground flex items-start gap-1.5">
              <Info size={12} className="mt-0.5 shrink-0" />
              Заказчик не выбран из базы — проверьте совпадения, чтобы не создать дубль.
            </p>
          )}

          <div className="space-y-1.5">
            <Label className="typo-descriptor">Контактное лицо</Label>
            <EntityCombobox
              value={contactName}
              onChange={(value) => { setContactName(value); setContactOption(null); }}
              onSelect={(option) => {
                setContactName(option.label);
                setContactOption(option);
                if (option.phone) setContactPhone(option.phone);
                if (option.email) setContactEmail(option.email);
              }}
              options={contactOptions}
              loading={directoryLoading}
              placeholder="Начните вводить ФИО"
              createLabel="Создать новое контактное лицо"
              onCreate={(query) => { setContactName(query); setContactOption(null); }}
            />
            {contactName.trim() && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Input
                  value={contactPhone}
                  onChange={e => setContactPhone(e.target.value)}
                  placeholder="+7 (999) 123-45-67"
                  inputMode="tel"
                  className="h-8 text-sm"
                />
                <Input
                  value={contactEmail}
                  onChange={e => setContactEmail(e.target.value)}
                  placeholder="email@example.com"
                  type="email"
                  className="h-8 text-sm"
                />
              </div>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Отмена</Button>
          <Button onClick={submit} disabled={saving}>{saving ? 'Сохранение…' : 'Создать'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
