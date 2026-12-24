import type { MaintenanceVisit, MaintenanceVisitFile } from '@/types/maintenance-visit';
import type { MonthlyProject } from '@/types/monthly-project';

export type EvidenceKind = 'to_journal' | 'photo_fix' | 'protocol' | 'visit_confirm' | 'to_confirm';
export type VisitFile = MaintenanceVisitFile & { visitId: string; date: string };
export type VisitEvidence = {
  visits: MaintenanceVisit[];
  files: Record<EvidenceKind, VisitFile[]>;
};

function documentKind(file: MaintenanceVisitFile): EvidenceKind | undefined {
  const isImage = file.mime_type?.startsWith('image/') ||
    (!file.mime_type && /\.(jpeg|jpg|webp|png|heic)$/i.test(file.original_name ?? ''));
  switch (file.category) {
    case 'journal_photo':
    case 'second_journal':
    case 'to_journal':
      return isImage || file.mime_type === 'application/pdf' || (!file.mime_type && /\.pdf$/i.test(file.original_name ?? ''))
        ? 'to_journal' : undefined;
    case 'to_apu_photos':
    case 'photo_fix':
    case 'ТО АПУ':
      return isImage ? 'photo_fix' : undefined;
    case 'protocol':
    case 'measurement_protocol':
      return 'protocol';
    case 'visit_confirm':
    case 'to_confirm':
      return file.category;
  }
}

export function eligibleVisit(v: MaintenanceVisit) {
  return !v.legacy_merged && (v.status === 'submitted' || v.status === 'verified');
}

export function visitEvidence(project: Pick<MonthlyProject, 'id' | 'addresses' | 'object_id'>,
  visits: MaintenanceVisit[], year: number, month: number) {
  const prefix = [year, String(month).padStart(2, '0'), ''].join('-');
  const byAddress = new Map<string, VisitEvidence>();
  const unassigned: MaintenanceVisit[] = [];
  const accepted: MaintenanceVisit[] = [];
  const period = visits.filter(v => v.monthly_project_id === project.id && v.visit_date?.startsWith(prefix));
  for (const visit of period) {
    const matches = project.addresses.filter(a =>
      (a.object_id ?? (project.addresses.length === 1 ? project.object_id : null)) === visit.object_id);
    if (matches.length !== 1) {
      unassigned.push(visit);
      continue;
    }
    const id = matches[0].id;
    const evidence: VisitEvidence = byAddress.get(id) ?? {
      visits: [], files: { to_journal: [], photo_fix: [], protocol: [], visit_confirm: [], to_confirm: [] },
    };
    byAddress.set(id, evidence);
    evidence.visits.push(visit);
    if (!eligibleVisit(visit)) continue;
    accepted.push(visit);
    for (const file of visit.files ?? []) {
      const kind = documentKind(file);
      if (kind && file.path) evidence.files[kind].push({ ...file, visitId: visit.id, date: visit.visit_date! });
    }
  }
  const files = (kind: EvidenceKind) => [...byAddress.values()].flatMap(group => group.files[kind]);
  return { byAddress, period, unassigned, accepted, files };
}
