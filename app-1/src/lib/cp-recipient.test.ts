import { describe, expect, it } from 'vitest';
import type { Project } from '@/types/project';
import { cpRecipient, cpRecipientLines } from './cp-recipient';

function projectWith(overrides: {
  clientName?: string;
  clientPhone?: string;
  clientEmail?: string;
  fullName?: string;
  contacts?: Array<{ full_name: string; position?: string; phone?: string; email?: string }>;
  contactPhone?: string;
  contactEmail?: string;
}): Project {
  return {
    client_name: overrides.clientName ?? '',
    client_phone: overrides.clientPhone,
    client_email: overrides.clientEmail,
    sites: [],
    sales: {
      questionnaire_data: {
        full_name: overrides.fullName ?? '',
        contacts: overrides.contacts ?? [],
        contact_phone: overrides.contactPhone ?? '',
        contact_email: overrides.contactEmail ?? '',
      },
    },
  } as unknown as Project;
}

describe('cpRecipient', () => {
  it('takes the organization from the project card and the first contact', () => {
    const recipient = cpRecipient(projectWith({
      clientName: 'ООО «Ромашка»',
      clientPhone: '+7 900 000-00-00',
      contacts: [
        { full_name: '', position: 'Секретарь' },
        { full_name: 'Иванов Иван', position: 'Директор', phone: '+7 900 111-11-11', email: 'ivan@romashka.ru' },
      ],
    }));

    expect(recipient).toEqual({
      organization: 'ООО «Ромашка»',
      contactName: 'Иванов Иван',
      contactPosition: 'Директор',
      contactPhone: '+7 900 111-11-11',
      contactEmail: 'ivan@romashka.ru',
    });
  });

  it('uses legacy questionnaire full_name as the contact and falls back for phone and email', () => {
    const recipient = cpRecipient(projectWith({
      clientName: 'ООО «Ромашка»',
      fullName: 'Петров Пётр',
      contactPhone: '+7 900 222-22-22',
      clientEmail: 'office@romashka.ru',
    }));

    expect(recipient.contactName).toBe('Петров Пётр');
    expect(recipient.contactPosition).toBe('');
    expect(recipient.contactPhone).toBe('+7 900 222-22-22');
    expect(recipient.contactEmail).toBe('office@romashka.ru');
  });

  it('does not duplicate the organization as a contact person', () => {
    const recipient = cpRecipient(projectWith({
      clientName: 'ООО «Ромашка»',
      fullName: 'ООО «Ромашка»',
      contacts: [{ full_name: '', position: 'Секретарь' }],
    }));

    expect(recipient.organization).toBe('ООО «Ромашка»');
    expect(recipient.contactName).toBe('');
    expect(recipient.contactPosition).toBe('');
  });

  it('falls back to the questionnaire name when the project card is empty', () => {
    const recipient = cpRecipient(projectWith({ fullName: 'ООО «Лютик»' }));
    expect(recipient.organization).toBe('ООО «Лютик»');
  });
});

describe('cpRecipientLines', () => {
  it('prints only filled fields and labels the organization first', () => {
    expect(cpRecipientLines({
      organization: 'ООО «Ромашка»',
      contactName: 'Иванов Иван',
      contactPosition: '',
      contactPhone: '',
      contactEmail: 'ivan@romashka.ru',
    })).toEqual([
      'Заказчик: ООО «Ромашка»',
      'Контактное лицо: Иванов Иван',
      'E-mail: ivan@romashka.ru',
    ]);
  });
});
