import type { Project } from '@/types/project';

/**
 * Получатель коммерческого предложения: организация-заказчик и её контактное
 * лицо. Данные берутся из карточек CRM: организация — из связанного паспорта
 * объекта, затем из карточки проекта и анкеты; контактное лицо — из анкеты,
 * карточки проекта и контактов объекта.
 */
export interface CpRecipient {
  organization: string;
  contactName: string;
  contactPosition: string;
  contactPhone: string;
  contactEmail: string;
}

/** Контактное лицо из паспорта объекта. */
export interface CpCustomerContact {
  name?: string;
  role?: string;
  phone?: string;
  email?: string;
}

/**
 * Заказчик из реестра объектов. В карточке проекта поле «Имя / Компания»
 * может хранить контактное лицо (так создаются заявки из лида), поэтому
 * организация берётся из связанного паспорта объекта.
 */
export interface CpCustomerObject {
  organization?: string;
  contacts?: CpCustomerContact[];
}

const clean = (value?: string | null) => (value ?? '').trim();

const firstFilled = (...values: Array<string | undefined | null>): string =>
  values.map(clean).find(Boolean) ?? '';

const normalized = (value?: string | null) =>
  (value ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]+/gi, ' ')
    .trim();

/** Одно и то же лицо в анкете и паспорте может быть записано с сокращениями. */
function samePerson(left: string, right: string): boolean {
  const a = normalized(left);
  const b = normalized(right);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

function findObjectContact(
  name: string,
  contacts: CpCustomerContact[] | undefined,
): CpCustomerContact | undefined {
  if (!name) return undefined;
  return (contacts ?? []).find((contact) => samePerson(contact.name ?? '', name));
}

export function cpRecipient(project: Project, customer?: CpCustomerObject): CpRecipient {
  const qd = project.sales?.questionnaire_data;
  const questionnaireContacts = qd?.contacts ?? [];
  const objectContacts = customer?.contacts ?? [];

  const questionnaireName = clean(qd?.full_name);
  const projectClient = clean(project.client_name);

  // Организация: паспорт связанного объекта — самый надёжный источник, потому
  // что в карточке проекта поле «Имя / Компания» может хранить ФИО контакта.
  const organization = firstFilled(customer?.organization, projectClient, questionnaireName);
  const projectContact = projectClient && projectClient !== organization ? projectClient : '';
  // Старые анкеты хранили ФИО контактного лица в full_name — используем его,
  // только если оно не совпадает с названием организации.
  const legacyContact =
    questionnaireName && questionnaireName !== organization && !projectContact ? questionnaireName : '';

  const questionnaireContact = questionnaireContacts.find((contact) => clean(contact.full_name));
  const firstObjectContact = objectContacts.find((contact) => clean(contact.name));

  // Контактное лицо: анкета → карточка проекта → контакты объекта.
  const contact: CpCustomerContact = questionnaireContact
    ? {
        name: clean(questionnaireContact.full_name),
        role: clean(questionnaireContact.position),
        phone: clean(questionnaireContact.phone),
        email: clean(questionnaireContact.email),
      }
    : projectContact
      ? {
          name: projectContact,
          role: clean(findObjectContact(projectContact, objectContacts)?.role),
          phone: clean(project.client_phone),
          email: clean(project.client_email),
        }
      : firstObjectContact
        ? { ...firstObjectContact, name: clean(firstObjectContact.name) }
        : { name: legacyContact };

  // Должность и контакты могут быть записаны в паспорте объекта, даже если
  // контактное лицо пришло из карточки проекта или анкеты.
  const objectMatch = findObjectContact(clean(contact.name), objectContacts);

  return {
    organization,
    contactName: clean(contact.name),
    // Должность печатаем только вместе с именем, иначе строка теряет смысл.
    contactPosition: clean(contact.name) ? firstFilled(contact.role, objectMatch?.role) : '',
    contactPhone: firstFilled(contact.phone, objectMatch?.phone, qd?.contact_phone, project.client_phone),
    contactEmail: firstFilled(contact.email, objectMatch?.email, qd?.contact_email, project.client_email),
  };
}

/**
 * Компактные данные заказчика из паспорта объекта для печати получателя КП.
 * Принимает объект структурно, чтобы не связывать чистый модуль с сервисом
 * паспортов.
 */
export function cpCustomerFromObject(
  object?: {
    client_name?: string | null;
    contacts_on_site?: Array<{
      name?: string | null;
      role?: string | null;
      phone?: string | null;
      email?: string | null;
    }> | null;
  } | null,
): CpCustomerObject | undefined {
  if (!object) return undefined;
  const organization = clean(object.client_name);
  const contacts = (object.contacts_on_site ?? []).map((contact) => ({
    name: clean(contact.name),
    role: clean(contact.role),
    phone: clean(contact.phone),
    email: clean(contact.email),
  }));
  if (!organization && contacts.length === 0) return undefined;
  return { organization, contacts };
}

/** Строки для правого верхнего угла документа; пустые поля не печатаются. */
export function cpRecipientLines(recipient: CpRecipient): string[] {
  const lines: string[] = [];
  if (recipient.organization) lines.push(`Заказчик: ${recipient.organization}`);
  if (recipient.contactName) lines.push(`Контактное лицо: ${recipient.contactName}`);
  if (recipient.contactPosition) lines.push(`Должность: ${recipient.contactPosition}`);
  if (recipient.contactPhone) lines.push(`Тел.: ${recipient.contactPhone}`);
  if (recipient.contactEmail) lines.push(`E-mail: ${recipient.contactEmail}`);
  return lines;
}
