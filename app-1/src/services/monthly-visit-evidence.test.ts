import { describe, expect, it } from 'vitest';
import type { MaintenanceVisit, MaintenanceVisitFile } from '@/types/maintenance-visit';
import { visitEvidence } from './monthly-visit-evidence';

const project = {
  id: '17',
  addresses: [{ id: '1', object_id: '40', address: 'Север' }, { id: '2', object_id: '41', address: 'Юг' }],
};
const visit = (patch: Partial<MaintenanceVisit> = {}): MaintenanceVisit => ({
  id: '101', object_id: '40', monthly_project_id: '17', visit_date: '2026-02-13', status: 'submitted',
  data: {}, last_changed_fields: [], ...patch,
});
const attachment = (category: string, patch: Partial<MaintenanceVisitFile> = {}): MaintenanceVisitFile => ({
  id: category, path: '/test/1', mime_type: 'image/jpeg', category, ...patch,
});

describe('ТО по выездам', () => {
  it('keeps every visit in the correct contract, year, calendar month and object', () => {
    const evidence = visitEvidence(project, [
      visit(), visit({ id: '102' }), visit({ id: '103', object_id: '41' }),
      visit({ monthly_project_id: '18' }), visit({ visit_date: '2025-02-13' }),
      visit({ visit_date: '2026-01-31' }), visit({ visit_date: null }),
    ], 2026, 2);
    expect(evidence.byAddress.get('1')?.visits.map(v => v.id)).toEqual(['101', '102']);
    expect(evidence.byAddress.get('2')?.visits.map(v => v.id)).toEqual(['103']);
    expect(evidence.period).toHaveLength(3);
  });

  it('never counts files from another address or misclassifies trigger logs as protocols', () => {
    const e = visitEvidence(project, [
      visit({ files: [attachment('second_journal'), attachment('to_rspi_files'), attachment('to_apu_photos', { mime_type: 'video/mp4' })] }),
      visit({ object_id: '41', files: [attachment('to_apu_photos'), attachment('protocol')] }),
    ], 2026, 2);
    expect(e.byAddress.get('1')?.files.to_journal).toHaveLength(1);
    expect(e.byAddress.get('1')?.files.photo_fix).toHaveLength(0);
    expect(e.byAddress.get('1')?.files.protocol).toHaveLength(0);
    expect(e.byAddress.get('2')?.files.photo_fix).toHaveLength(1);
    expect(e.byAddress.get('2')?.files.to_journal).toHaveLength(0);
    expect(e.byAddress.get('2')?.files.protocol).toHaveLength(1);
  });

  it('displays incomplete and cumulative records without using them as proof', () => {
    const files = [attachment('journal_photo'), attachment('to_apu_photos')];
    const e = visitEvidence(project, [
      visit({ status: 'rework', files }), visit({ status: 'in_progress', files }),
      visit({ legacy_merged: true, files }), visit({ status: 'draft', files }),
    ], 2026, 2);
    expect(e.byAddress.get('1')?.visits).toHaveLength(4);
    expect(e.files('to_journal')).toHaveLength(0);
    expect(e.accepted).toEqual([]);
  });

  it('only credits readable journal attachments and keeps references to their original visit', () => {
    const e = visitEvidence(project, [visit({ files: [
      attachment('journal_photo', { mime_type: 'video/mp4' }),
      attachment('journal_photo', { path: undefined }),
      attachment('second_journal', { mime_type: 'application/pdf' }),
    ] })], 2026, 2);
    expect(e.files('to_journal').map(f => [f.visitId, f.category])).toEqual([['101', 'second_journal']]);
  });

  it('does not assign a visit to two addresses or match by address text', () => {
    const duplicate = { ...project, addresses: project.addresses.map(a => ({ ...a, object_id: '40' })) };
    const e = visitEvidence(duplicate, [visit(), visit({ object_id: '42', object_address: 'Север' })], 2026, 2);
    expect(e.unassigned).toHaveLength(2);
    expect(e.byAddress.size).toBe(0);
  });
});
