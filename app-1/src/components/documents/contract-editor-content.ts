import type { ContractData, ContractSection } from '@/services/contract-pdf-generator';

const dynamicValueLabels = (data: ContractData) => [
  ['Номер договора', data.number], ['Город', data.city], ['Заказчик', data.customer.name],
  ['Юридический адрес', data.customer.address], ['Адрес объекта', data.object_address],
  ['Наименование объекта', data.object_name], ['Ответственный подрядчика', data.responsible_contractor],
  ['Ответственный заказчика', data.responsible_customer],
  // Single-character values (especially numeric CRM values) are too
  // ambiguous to decorate by substring: a value of "1" would turn every
  // section number into a new <mark>, constantly reshaping the editor DOM.
  ].filter(([, value]) => value.trim().length > 1) as [string, string][];

export function editorTextFor(sections: ContractSection[], data: ContractData): string {
  const heading = [`ДОГОВОР № ${data.number || '—'}`, `г. ${data.city || '—'}`, `Заказчик: ${data.customer.name || '—'}`,
    `Юридический адрес: ${data.customer.address || '—'}`, '', ''].join('\n');
  return `${heading}${sections.map((section) => `${section.title}\n${section.body}`).join('\n\n')}`;
}

function escapeHtml(value: string): string {
  return value.replace(new RegExp('[&<>"]', 'g'), (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] ?? char));
}

export function highlightedEditorHtml(text: string, data: ContractData): string {
  let html = escapeHtml(text);
  dynamicValueLabels(data).sort((a, b) => b[1].length - a[1].length).forEach(([label, value]) => {
    const escaped = escapeHtml(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    html = html.replace(new RegExp(escaped, 'g'), `<mark class="contract-variable" title="${escapeHtml(label)} · значение из CRM">${escapeHtml(value)}</mark>`);
  });
  return html.replace(/\n/g, '<br />');
}

export function updateDynamicValues(text: string, previous: ContractData, current: ContractData): string {
  const oldValues = [previous.number, previous.city, previous.customer.name, previous.customer.address, previous.object_address, previous.object_name, previous.responsible_contractor, previous.responsible_customer];
  const newValues = [current.number, current.city, current.customer.name, current.customer.address, current.object_address, current.object_name, current.responsible_contractor, current.responsible_customer];
  return oldValues.reduce((result, oldValue, index) => {
    const nextValue = newValues[index];
    return oldValue && nextValue && oldValue !== nextValue ? result.split(oldValue).join(nextValue) : result;
  }, text);
}

export function sectionsFromEditorText(text: string, original: ContractSection[]): ContractSection[] {
  return original.map((section, index) => {
    const start = text.indexOf(section.title);
    if (start < 0) return section;
    const bodyStart = start + section.title.length;
    const nextStarts = original.slice(index + 1).map((next) => text.indexOf(next.title, bodyStart)).filter((position) => position >= 0);
    const body = text.slice(bodyStart, nextStarts[0] ?? text.length).replace(/^\s+/, '').trim();
    return { ...section, body };
  });
}
