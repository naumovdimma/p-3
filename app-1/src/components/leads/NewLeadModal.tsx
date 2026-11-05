import { useState, useEffect, useRef } from 'react';
import { Plus, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import type { Lead, LeadChannel, LeadWorkDirection } from '@/types/lead';
import { CHANNEL_LABELS, WORK_DIRECTION_LABELS } from '@/types/lead';
import { formatRussianPhone } from '@/lib/phone-format';
import { isValidEmailValue, normalizeContactValues, normalizeEmailValue } from '@/lib/contact-values';
import { apiErrorMessage } from '@/lib/api-error';
import { ContactValuesField } from '@/components/contacts/ContactValuesField';

import { createLead, findLeadDuplicates, type LeadDuplicate } from '@/services/leads-data';
import { searchContacts, type ContactSuggestion } from '@/services/contacts-data';

interface NewLeadForm {
  client_name: string;
  phones: string[];
  emails: string[];
  client_address: string;
  client_inn: string;
  client_bik: string;
  client_account: string;
  client_comment: string;
  channel: LeadChannel;
  agent: string;
  work_directions: LeadWorkDirection[];
  budget_amount: string;
  target_deadline: string;
  needs_survey: boolean;
}

const emptyForm: NewLeadForm = {
  client_name: '',
  phones: [''],
  emails: [''],
  client_address: '',
  client_inn: '',
  client_bik: '',
  client_account: '',
  client_comment: '',
  channel: 'phone',
  agent: '',
  work_directions: [],
  budget_amount: '',
  target_deadline: '',
  needs_survey: false,
};


interface NewLeadModalProps {
  onCreated: (lead: Lead) => void;
}

export function NewLeadModal({ onCreated }: NewLeadModalProps) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<NewLeadForm>(emptyForm);
  const [loading, setLoading] = useState(false);
  const [contactSuggestions, setContactSuggestions] = useState<ContactSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [contactSelected, setContactSelected] = useState(false);
  const [duplicates, setDuplicates] = useState<LeadDuplicate[]>([]);
  const [dupAcknowledged, setDupAcknowledged] = useState(false);

  const update = <K extends keyof NewLeadForm>(key: K, value: NewLeadForm[K]) => {
    setForm(prev => ({ ...prev, [key]: value }));
    if (key === 'client_name') setContactSelected(false);
  };

  const toggleWorkDirection = (direction: LeadWorkDirection, checked: boolean) => {
    update(
      'work_directions',
      checked
        ? [...form.work_directions, direction]
        : form.work_directions.filter(item => item !== direction),
    );
  };

  // Contact name search with debounce
  useEffect(() => {
    if (contactSelected || form.client_name.length < 2) {
      setContactSuggestions([]);
      return;
    }
    setShowSuggestions(true);
    const timer = setTimeout(async () => {
      const results = await searchContacts(form.client_name);
      setContactSuggestions(results);
    }, 300);
    return () => clearTimeout(timer);
  }, [form.client_name, contactSelected]);

  // Проверка на дубли по ИНН / телефону / email / названию
  useEffect(() => {
    if (!open) return;
    const primaryPhone = normalizeContactValues(form.phones)[0] || '';
    const primaryEmail = normalizeContactValues(form.emails)[0] || '';
    const timer = setTimeout(async () => {
      const hasSignal =
        form.client_inn.replace(/\D/g, '').length >= 10 ||
        primaryPhone.replace(/\D/g, '').length >= 10 ||
        primaryEmail.includes('@') ||
        form.client_name.trim().length > 3;
      if (!hasSignal) {
        setDuplicates([]);
        return;
      }
      const found = await findLeadDuplicates({
        client_inn: form.client_inn,
        client_phone: primaryPhone,
        client_email: primaryEmail,
        client_name: form.client_name,
      });
      setDuplicates(found);
      setDupAcknowledged(false);
    }, 500);
    return () => clearTimeout(timer);
  }, [open, form.client_inn, form.phones, form.emails, form.client_name]);

  const selectContact = (contact: ContactSuggestion) => {
    setForm(prev => ({
      ...prev,
      client_name: contact.name,
      phones: contact.phone ? [formatRussianPhone(contact.phone)] : prev.phones,
      emails: contact.email ? [contact.email] : prev.emails,
      client_address: contact.address || prev.client_address,
      client_inn: contact.inn || prev.client_inn,
    }));
    setContactSelected(true);
    setShowSuggestions(false);
  };

  const isValid = form.client_name.trim().length > 0
    && (!form.client_bik || form.client_bik.length === 9)
    && (!form.client_account || form.client_account.length === 20)
    && (duplicates.length === 0 || dupAcknowledged);

  const handleCreate = async () => {
    if (!isValid) return;
    setLoading(true);
    try {
      const emails = normalizeContactValues(form.emails.map(normalizeEmailValue));
      const invalidEmail = emails.find(value => value && !isValidEmailValue(value));
      if (invalidEmail) {
        toast.error('Проверьте формат email', { description: invalidEmail });
        return;
      }
      const lead = await createLead({
        client_name: form.client_name.trim(),
        client_phone: normalizeContactValues(form.phones)[0] || undefined,
        phones: normalizeContactValues(form.phones),
        client_email: emails[0] || undefined,
        emails,
        client_address: form.client_address.trim() || undefined,
        client_inn: form.client_inn.trim() || undefined,
        client_bik: form.client_bik.trim() || undefined,
        client_account: form.client_account.trim() || undefined,
        client_comment: form.client_comment.trim() || undefined,
        channel: form.channel,
        agent: form.agent.trim() || undefined,
        work_directions: form.work_directions,
        budget_amount: form.budget_amount ? Number(form.budget_amount) : undefined,
        target_deadline: form.target_deadline || undefined,
        needs_survey: form.needs_survey,
      });

      onCreated(lead);
      setForm(emptyForm);
      setOpen(false);
      toast.success('Лид создан', { description: `${lead.request_number || 'Новый лид'} — ${lead.client_name}` });
    } catch (e) {
      toast.error('Ошибка создания лида', { description: apiErrorMessage(e, 'Проверьте заполненные поля и повторите попытку.') });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) { setForm(emptyForm); setDuplicates([]); setDupAcknowledged(false); } }}>
      <DialogTrigger asChild>
        <Button size="sm" className="h-9 gap-1.5">
          <Plus size={16} />
          Новый лид
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[520px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="typo-h2">Новый лид</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {duplicates.length > 0 && (
            <div className="rounded-lg border border-[hsl(var(--status-warning)/.3)] bg-[hsl(var(--status-warning-bg))] p-3 space-y-2">
              <div className="flex items-center gap-2 text-sm font-medium text-[hsl(var(--status-warning))]">
                <AlertTriangle size={16} />
                Похоже, такой клиент уже есть ({duplicates.length})
              </div>
              <div className="space-y-1">
                {duplicates.slice(0, 4).map(d => (
                  <div key={d.lead.id} className="text-sm text-foreground">
                    <span className="font-mono text-xs text-muted-foreground mr-2">{d.lead.request_number}</span>
                    {d.lead.client_name}
                    <span className="text-xs text-muted-foreground"> — совпадение: {d.matches.join(', ')}</span>
                  </div>
                ))}
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8"
                onClick={() => setDupAcknowledged(true)}
                disabled={dupAcknowledged}
              >
                {dupAcknowledged ? 'Дубль подтверждён — можно создавать' : 'Всё равно создать новый лид'}
              </Button>
            </div>
          )}
          {/* Client name with autocomplete */}
          <div className="space-y-1.5 relative">
            <Label className="typo-text font-medium">Контактное лицо <span className="text-destructive">*</span></Label>
            <Input
              placeholder="Начните вводить ФИО..."
              value={form.client_name}
              onChange={e => update('client_name', e.target.value)}
              onFocus={() => { if (contactSuggestions.length > 0) setShowSuggestions(true); }}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
              autoComplete="off"
            />
            {showSuggestions && !contactSelected && form.client_name.length >= 2 && (
              <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-popover border border-border rounded-lg shadow-lg max-h-48 overflow-auto">
                {contactSuggestions.length > 0 ? (
                  contactSuggestions.map(c => (
                    <button
                      key={`${c.source}-${c.id}`}
                      type="button"
                      className="w-full text-left px-3 py-2 hover:bg-accent transition-colors text-sm"
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => selectContact(c)}
                    >
                      <div className="font-medium">{c.name}</div>
                      <div className="text-xs text-muted-foreground flex gap-2">
                        {c.phone && <span>{c.phone}</span>}
                        {c.email && <span>{c.email}</span>}
                        {c.inn && <span>ИНН: {c.inn}</span>}
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="px-3 py-2 text-sm text-muted-foreground">
                    Контакт не найден в базе
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Phone & Email */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ContactValuesField
              label="Телефоны"
              kind="phone"
              values={form.phones}
              onChange={values => update('phones', values)}
              hint="Основной телефон — первый в списке."
            />
            <ContactValuesField
              label="Email"
              kind="email"
              values={form.emails}
              onChange={values => update('emails', values)}
              hint="Основной email — первый в списке."
            />
          </div>

          {/* Address & INN */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="typo-text font-medium">Адрес</Label>
              <Input
                placeholder="ул. Ленина, 42"
                value={form.client_address}
                onChange={e => update('client_address', e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="typo-text font-medium">ИНН</Label>
              <Input
                placeholder="1234567890"
                value={form.client_inn}
                onChange={e => update('client_inn', e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="typo-text font-medium">БИК</Label>
              <Input inputMode="numeric" maxLength={9} placeholder="9 цифр" value={form.client_bik} onChange={e => update('client_bik', e.target.value.replace(/\D/g, ''))} />
              {form.client_bik && form.client_bik.length !== 9 && <p className="text-xs text-destructive">БИК должен содержать 9 цифр</p>}
            </div>
            <div className="space-y-1.5">
              <Label className="typo-text font-medium">Расчётный счёт</Label>
              <Input inputMode="numeric" maxLength={20} placeholder="20 цифр" value={form.client_account} onChange={e => update('client_account', e.target.value.replace(/\D/g, ''))} />
              {form.client_account && form.client_account.length !== 20 && <p className="text-xs text-destructive">Счёт должен содержать 20 цифр</p>}
            </div>
          </div>

          {/* Channel & Agent */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="typo-text font-medium">Канал</Label>
              <Select value={form.channel} onValueChange={v => update('channel', v as LeadChannel)}>
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.entries(CHANNEL_LABELS) as [LeadChannel, string][]).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="typo-text font-medium">Агент</Label>
              <Input
                placeholder="Имя агента"
                value={form.agent}
                onChange={e => update('agent', e.target.value)}
              />
            </div>
          </div>

          {/* Qualification */}
          <fieldset className="space-y-2">
            <legend className="typo-text font-medium">Направления работ</legend>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-lg border border-border p-3">
              {(Object.entries(WORK_DIRECTION_LABELS) as [LeadWorkDirection, string][]).map(([key, label]) => (
                <label key={key} className="flex min-h-9 cursor-pointer items-start gap-2 py-1 text-sm">
                  <Checkbox
                    className="mt-0.5 shrink-0"
                    checked={form.work_directions.includes(key)}
                    onCheckedChange={checked => toggleWorkDirection(key, checked === true)}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="space-y-1.5 sm:w-1/2">
            <Label className="typo-text font-medium">Бюджет, ₽</Label>
            <Input
              type="number"
              placeholder="0"
              value={form.budget_amount}
              onChange={e => update('budget_amount', e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 items-end">
            <div className="space-y-1.5">
              <Label className="typo-text font-medium">Желаемый срок</Label>
              <Input
                type="date"
                value={form.target_deadline}
                onChange={e => update('target_deadline', e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between gap-3 h-9">
              <Label className="typo-text font-medium">Нужно обследование</Label>
              <Switch
                checked={form.needs_survey}
                onCheckedChange={v => update('needs_survey', v)}
              />
            </div>
          </div>



          {/* Comment */}
          <div className="space-y-1.5">
            <Label className="typo-text font-medium">Комментарий</Label>
            <Textarea
              placeholder="Дополнительная информация..."
              value={form.client_comment}
              onChange={e => update('client_comment', e.target.value)}
              rows={3}
            />
          </div>
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Отмена</Button>
          </DialogClose>
          <Button onClick={handleCreate} disabled={!isValid || loading}>
            {loading ? 'Создание...' : 'Создать'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
