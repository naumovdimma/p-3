import { http, isBackendAvailable } from '@/services/http-client';
import type { BackendContact } from './api-records';
import { getLeads } from '@/services/leads-data';

export interface ContactSuggestion {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  inn?: string;
  bik?: string;
  account?: string;
  source: 'lead' | 'project' | 'contact';
}

/**
 * Search contacts by name fragment.
 * Tries backend first (/contact/search?q=...), falls back to searching loaded leads.
 */
export async function searchContacts(query: string): Promise<ContactSuggestion[]> {
  if (!query || query.length < 2) return [];

  if (await isBackendAvailable()) {
    try {
      const data = await http.get<BackendContact[]>('/contact/search', { q: query });
      return data.map((c) => ({
        id: String(c.id),
        name: c.name || c.client_name || '',
        phone: c.phone || c.client_phone || undefined,
        email: c.email || c.client_email || undefined,
        address: c.address || c.client_address || undefined,
        inn: c.inn || c.client_inn || undefined,
        bik: c.bik || c.client_bik || undefined,
        account: c.account || c.client_account || undefined,
        source: (['lead', 'project', 'contact'].includes(c.source) ? c.source : 'lead') as ContactSuggestion['source'],
      }));
    } catch (e) {
      console.warn('[searchContacts] Backend error, falling back to local', e);
    }
  }

  // Fallback: search through locally loaded leads
  try {
    const leads = await getLeads();
    const q = query.toLowerCase();
    return leads
      .filter(l => l.client_name.toLowerCase().includes(q))
      .slice(0, 10)
      .map(l => ({
        id: l.id,
        name: l.client_name,
        phone: l.client_phone || undefined,
        email: l.client_email || undefined,
        address: l.client_address || undefined,
        inn: l.client_inn || undefined,
        source: 'lead' as const,
      }));
  } catch (e) {
    console.warn('[searchContacts] Local fallback error', e);
    return [];
  }
}
