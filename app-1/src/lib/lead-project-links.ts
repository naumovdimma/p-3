import type { Lead } from '@/types/lead';
import type { Project } from '@/types/project';

const normText = (value?: string) =>
  (value || '').toLowerCase().replace(/[«»"'.,]/g, '').replace(/\s+/g, ' ').trim();

const normDigits = (value?: string) => (value || '').replace(/\D/g, '');

/**
 * A project is considered related to a lead when there is an explicit link or
 * the contact data matches. Explicit links always win in the UI; heuristic
 * matches are shown separately so they do not look like a confirmed relation.
 */
export function isProjectLinkedToLead(project: Project, lead: Lead): boolean {
  if (lead.project_id && String(lead.project_id) === String(project.id)) return true;
  if (project.lead_id && String(project.lead_id) === String(lead.id)) return true;

  const leadObjectId = lead.object_id ? String(lead.object_id) : '';
  if (leadObjectId) {
    if (project.object_id && String(project.object_id) === leadObjectId) return true;
    if ((project.sites ?? []).some(site => site.object_id && String(site.object_id) === leadObjectId)) return true;
  }

  const leadRequest = normText(lead.request_number);
  if (leadRequest && normText(project.request_number) === leadRequest) return true;

  const leadInn = normDigits(lead.client_inn);
  const projectInn = normDigits(project.client_inn);
  if (leadInn && projectInn && leadInn === projectInn) return true;

  const leadEmail = normText(lead.client_email);
  const projectEmail = normText(project.client_email);
  if (leadEmail && projectEmail && leadEmail === projectEmail) return true;

  const leadPhone = normDigits(lead.client_phone).slice(-10);
  const projectPhone = normDigits(project.client_phone).slice(-10);
  if (leadPhone.length === 10 && projectPhone.length === 10 && leadPhone === projectPhone) return true;

  const leadAddress = normText(lead.client_address);
  const projectAddresses = [project.address, ...(project.sites ?? []).map(site => site.address)]
    .map(normText)
    .filter(Boolean);
  if (leadAddress && projectAddresses.includes(leadAddress)) return true;

  const leadName = normText(lead.client_name);
  const projectClient = normText(project.client_name);
  return leadName.length > 2 && projectClient.length > 2 && leadName === projectClient;
}

/** A project already linked to another lead cannot be attached to this one. */
export function isProjectLinkedToAnotherLead(project: Project, lead: Lead): boolean {
  return project.lead_id != null && String(project.lead_id) !== String(lead.id);
}

/** The project explicitly connected to the lead (not a contact-data guess). */
export function getExplicitLeadProject(lead: Lead, projects: Project[]): Project | undefined {
  if (lead.project_id) {
    const byId = projects.find(project => String(project.id) === String(lead.project_id));
    if (byId) return byId;
  }

  return projects.find(project => project.lead_id != null && String(project.lead_id) === String(lead.id));
}
