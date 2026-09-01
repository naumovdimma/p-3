import { contractObjectPhrase, formatContractAddresses, formatContractObjects, type ContractData, type ContractSection } from '@/services/contract-pdf-generator';

const dynamicValueLabels = (data: ContractData) => [
  ['Номер договора', data.number], ['Город', data.city], ['Заказчик', data.customer.name],
  ['Юридический адрес', data.customer.address], ['Объекты проекта', formatContractObjects(data.objects) || formatContractAddresses(data.object_address)],
  ['Ответственный подрядчика', data.responsible_contractor],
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

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
  const oldValues = [previous.number, previous.city, previous.customer.name, previous.customer.address, formatContractObjects(previous.objects) || formatContractAddresses(previous.object_address), previous.object_name, previous.responsible_contractor, previous.responsible_customer];
  const newValues = [current.number, current.city, current.customer.name, current.customer.address, formatContractObjects(current.objects) || formatContractAddresses(current.object_address), current.object_name, current.responsible_contractor, current.responsible_customer];
  let result = oldValues.reduce((value, oldValue, index) => {
    const nextValue = newValues[index];
    return oldValue && nextValue && oldValue !== nextValue ? value.split(oldValue).join(nextValue) : value;
  }, text);

  // The first render can happen before the CRM/project request resolves. In
  // that case the initial document contains placeholders ("—"), so there is
  // no old value to replace above. Update only the labelled dynamic lines and
  // the subject line; this keeps arbitrary text edited by the user intact.
  const replaceLine = (label: string, value: string) => {
    const replacement = value || '—';
    result = result.replace(new RegExp(`^(${escapeRegExp(label)} )[^\\n]*`, 'gm'), `$1${replacement}`);
  };
  replaceLine('ДОГОВОР №', current.number);
  replaceLine('г.', current.city);
  replaceLine('Заказчик:', current.customer.name);
  replaceLine('Юридический адрес:', current.customer.address);
  result = result.replace(/(1\.1\. Подрядчик обязуется выполнить комплекс работ на объекте: )[^.\n]*(\.)/, `$1${contractObjectPhrase(current) || '—'}$2`);
  return result;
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
