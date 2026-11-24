import type { Project } from '@/types/project';

/**
 * Получатель коммерческого предложения: организация-заказчик и её контактное
 * лицо. Данные берутся из карточек CRM: заказчик — из карточки проекта, контакт
 * — первый контакт анкеты, затем телефон/почта из анкеты и карточки проекта.
 */
export interface CpRecipient {
  organization: string;
  contactName: string;
  contactPosition: string;
  contactPhone: string;
  contactEmail: string;
}

const clean = (value?: string | null) => (value ?? '').trim();

const firstFilled = (...values: Array<string | undefined | null>): string =>
  values.map(clean).find(Boolean) ?? '';

export function cpRecipient(project: Project): CpRecipient {
  const qd = project.sales.questionnaire_data;
  const contacts = qd?.contacts ?? [];
  const primary = contacts.find((contact) => clean(contact.full_name)) ?? contacts[0];

  const questionnaireName = clean(qd?.full_name);
  const organization = clean(project.client_name) || questionnaireName;
  // Старые анкеты хранили ФИО контактного лица в full_name — используем его,
  // только если оно не совпадает с названием организации.
  const legacyContact = questionnaireName && questionnaireName !== organization ? questionnaireName : '';
  const contactName = clean(primary?.full_name) || legacyContact;

  return {
    organization,
    contactName,
    // Должность печатаем только вместе с именем, иначе строка теряет смысл.
    contactPosition: contactName ? clean(primary?.position) : '',
    contactPhone: firstFilled(primary?.phone, qd?.contact_phone, project.client_phone),
    contactEmail: firstFilled(primary?.email, qd?.contact_email, project.client_email),
  };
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
