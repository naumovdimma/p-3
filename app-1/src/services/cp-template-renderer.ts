import type { CPTextBlock, Project } from '@/types/project';
import type { DocumentTemplateMetadata } from './document-templates';
import { generateCommercialProposalTemplatePdf } from './cp-pdf-generator';
import { generatePskSystemaCpPdf, type PskSystemaCpLine } from './psk-systema-cp-pdf-generator';
import { generateMonthlyCPPdf, type MonthlyCPSiteSummary } from './monthly-cp-pdf-generator';
import type { PdfCompany } from './legal-entities';
import { groupLinesBySection } from '@/lib/cp-sections';
import { cpRecipient, type CpCustomerObject } from '@/lib/cp-recipient';

interface ProjectProposalItem {
  item: { name: string; unit: string };
  qty: number;
  total: number;
  siteId: string;
  /** Раздел КП (блок по системе); старые КП приходят без него. */
  section?: string;
}

function pskProjectLines(
  project: Project,
  oneTimeItems: ProjectProposalItem[],
  monthlyItems: ProjectProposalItem[],
  finalOneTime: number,
  finalMonthly: number,
  sectionTitles?: Record<string, string>,
): PskSystemaCpLine[] {
  const sites = project.sites ?? [];
  const addressFor = (siteId: string) => siteId === '__common__'
    ? sites.map((site) => site.address).filter(Boolean).join('; ')
    : sites.find((site) => site.id === siteId)?.address ?? project.address ?? '';
  const oneTimeBase = oneTimeItems.reduce((sum, entry) => sum + entry.total, 0);
  const monthlyBase = monthlyItems.reduce((sum, entry) => sum + entry.total, 0);
  const toLine = (entry: ProjectProposalItem, isMonthly: boolean): PskSystemaCpLine => {
    const base = isMonthly ? monthlyBase : oneTimeBase;
    const target = isMonthly ? finalMonthly : finalOneTime;
    const total = base > 0 ? entry.total * target / base : 0;
    return {
      address: addressFor(entry.siteId),
      name: entry.item.name,
      term: isMonthly ? '1 мес.' : '40 р.дн.',
      quantity: entry.qty,
      unit: entry.item.unit,
      price: entry.qty > 0 ? total / entry.qty : total,
    };
  };
  const groups = groupLinesBySection(
    [
      ...oneTimeItems.map((entry) => ({ ...entry, isMonthly: false })),
      ...monthlyItems.map((entry) => ({ ...entry, isMonthly: true })),
    ],
    sectionTitles,
  );
  return groups.flatMap((group) => [
    ...group.oneTime.map((entry) => ({ ...toLine(entry, false), section: group.title })),
    ...group.monthly.map((entry) => ({ ...toLine(entry, true), section: group.title })),
  ]);
}

/** Keeps the existing generators behind the directory template contract. */
export function generateProjectCpByTemplate(
  template: DocumentTemplateMetadata,
  project: Project,
  oneTimeItems: ProjectProposalItem[],
  monthlyItems: ProjectProposalItem[],
  finalOneTime: number,
  finalMonthly: number,
  siteLabel?: string,
  company?: PdfCompany,
  sectionTitles?: Record<string, string>,
  textBlocks?: CPTextBlock[],
  /** Заказчик из паспорта объекта: организация и контактные лица. */
  customer?: CpCustomerObject,
): Blob {
  const titles = sectionTitles ?? project.sales.cp_section_titles;
  if (template.template_key === 'cp_psk_systema') {
    return generatePskSystemaCpPdf({
      outgoingNumber: String(project.request_number || '').replace(/^\D+/, '') || String(project.request_number || ''),
      date: new Date().toLocaleDateString('ru-RU'),
      incomingNumber: '',
      incomingDate: '',
      addresses: project.address || project.sales.questionnaire_data?.object_address || '',
      section: 'Работы и услуги',
      lines: pskProjectLines(project, oneTimeItems, monthlyItems, finalOneTime, finalMonthly, titles),
      validityMonths: 1,
      recipient: cpRecipient(project, customer),
    });
  }
  return generateCommercialProposalTemplatePdf(
    project,
    oneTimeItems,
    monthlyItems,
    finalOneTime,
    finalMonthly,
    siteLabel,
    company,
    titles,
    textBlocks,
    customer,
  );
}

/** Monthly service has the same linked-template choice as a regular project. */
export function generateMonthlyCpByTemplate(
  template: DocumentTemplateMetadata,
  input: Parameters<typeof generateMonthlyCPPdf>[0],
): Blob {
  if (template.template_key === 'cp_psk_systema') {
    const blockLabels = input.sites.flatMap((site) => site.blocks.map((block) => block.label)).filter(Boolean);
    const lines: PskSystemaCpLine[] = [{
      address: input.sites.map((site) => site.address).filter(Boolean).join('; '),
      name: blockLabels.length > 0 ? `Техническое обслуживание: ${blockLabels.join(', ')}` : 'Техническое обслуживание и каналы связи',
      term: '1 мес.',
      quantity: 1,
      unit: 'мес.',
      price: input.monthlyTotal,
    }];
    return generatePskSystemaCpPdf({
      outgoingNumber: input.requestNumber,
      date: new Date().toLocaleDateString('ru-RU'),
      incomingNumber: '',
      incomingDate: '',
      addresses: lines[0].address,
      section: 'Техническое обслуживание',
      lines,
      validityMonths: input.validityLabel.includes('3') ? 3 : 1,
    });
  }
  return generateMonthlyCPPdf(input);
}
