import { describe, expect, it } from 'vitest';
import { resolveCpTemplate, type DocumentTemplateMetadata } from './document-templates';

const templates: DocumentTemplateMetadata[] = [
  { id: '10', name: 'Р-3', type: 'cp', template_key: 'cp_r3' },
  { id: '11', name: 'ПСК', type: 'cp', template_key: 'cp_psk_systema' },
];

describe('resolveCpTemplate', () => {
  it('uses the template linked to the legal entity', () => {
    expect(resolveCpTemplate({ document_template_id: '11' }, templates).template_key).toBe('cp_psk_systema');
  });

  it('falls back to the R-3 renderer when an entity has no link', () => {
    expect(resolveCpTemplate({}, templates).template_key).toBe('cp_r3');
  });
});
