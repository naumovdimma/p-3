import { objectsApi } from '@/services/object-passports';
import { getLeads } from '@/services/leads-data';
import { contactValuesList } from '@/lib/contact-values';
import type { ComboboxOption } from '@/components/objects/EntityCombobox';

/**
 * Справочник заказчиков и контактных лиц для поиска в формах объектов.
 * Заказчик и контактное лицо — разные сущности: первый берётся из паспортов
 * объектов, второе — из контактных лиц объектов и карточек лидов.
 */
export interface ContactDirectory {
  customers: ComboboxOption[];
  contacts: ComboboxOption[];
}

const key = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ');

const CUSTOMER_SOURCE_LABEL: Record<string, string> = {
  lead: 'Заказчик · лид',
  object: 'Заказчик · объект',
};

export async function loadContactDirectory(): Promise<ContactDirectory> {
  const [leads, objects] = await Promise.all([
    getLeads().catch(() => null),
    Promise.resolve(objectsApi.list()),
  ]);

  const customers = new Map<string, ComboboxOption>();
  const contacts = new Map<string, ComboboxOption>();

  /** Ссылка на карточку важнее текстовой копии: лид приоритетнее паспорта объекта. */
  const applySource = (
    entry: ComboboxOption,
    kind?: ComboboxOption['kind'],
    sourceId?: string,
  ) => {
    if (kind === 'lead' && sourceId) {
      entry.kind = 'lead';
      entry.sourceId = sourceId;
    } else if (!entry.sourceId) {
      entry.kind = 'object';
    }
    entry.description = CUSTOMER_SOURCE_LABEL[entry.kind ?? 'object'] ?? 'Заказчик';
  };

  const addCustomer = (
    name: string | undefined,
    inn?: string,
    address?: string,
    kind?: ComboboxOption['kind'],
    sourceId?: string,
  ) => {
    const label = (name || '').trim();
    if (!label) return;
    const cleanInn = (inn || '').trim();
    const nameKey = key(label);
    const conflictKey = cleanInn ? `${nameKey}|${key(cleanInn)}` : '';

    // Одна организация встречается и с ИНН, и без него — объединяем по
    // названию. Разные ИНН при одинаковом названии оставляем раздельно,
    // чтобы не склеить две разные компании.
    let existing = customers.get(nameKey);
    if (existing?.inn && cleanInn && key(existing.inn) !== key(cleanInn)) {
      existing = customers.get(conflictKey);
    }

    if (!existing) {
      const id = conflictKey || nameKey;
      const created: ComboboxOption = {
        id,
        label,
        inn: cleanInn || undefined,
        address: (address || '').trim() || undefined,
        kind,
        sourceId,
      };
      applySource(created, kind, sourceId);
      customers.set(id, created);
      return;
    }

    if (cleanInn && !existing.inn) existing.inn = cleanInn;
    if (!existing.address && address?.trim()) existing.address = address.trim();
    applySource(existing, kind, sourceId);
  };

  objects.forEach((object) => {
    addCustomer(object.client_name, object.client_inn, object.address, 'object');
    (object.contacts_on_site || []).forEach((contact, index) => {
      const name = (contact.name || '').trim();
      if (!name) return;
      const id = `site|${object.id}|${index}|${key(name)}`;
      contacts.set(id, {
        id,
        label: name,
        phone: contact.phone,
        email: contact.email,
        description: [contact.role, object.client_name || 'Контакт на объекте'].filter(Boolean).join(' · '),
        address: object.address,
        kind: 'site_contact',
        customerName: object.client_name,
      });
    });
  });

  leads?.forEach((lead) => {
    const name = (lead.client_name || '').trim();
    if (!name) return;
    const phones = contactValuesList(lead.client_phone, lead.phones);
    const emails = contactValuesList(lead.client_email, lead.emails);
    const contactId = `lead|${lead.id}`;
    contacts.set(contactId, {
      id: contactId,
      label: name,
      phone: phones[0],
      email: emails[0],
      inn: lead.client_inn,
      address: lead.client_address,
      description: 'Контактное лицо из лидов',
      kind: 'lead',
      sourceId: String(lead.id),
      customerName: name,
    });
    // Заказчики из старых лидов остаются доступны в поиске.
    addCustomer(name, lead.client_inn, lead.client_address, 'lead', String(lead.id));
  });

  return {
    customers: [...customers.values()],
    contacts: [...contacts.values()],
  };
}

/** Связанные с заказчиком контакты показываются первыми. */
export function sortContactsForCustomer(contacts: ComboboxOption[], customerName: string): ComboboxOption[] {
  const target = key(customerName);
  if (!target) return contacts;
  return [...contacts].sort((a, b) => {
    const aRelated = key(a.customerName || '') === target ? 0 : 1;
    const bRelated = key(b.customerName || '') === target ? 0 : 1;
    return aRelated - bRelated;
  });
}
