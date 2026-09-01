import { useEffect, useMemo, useRef, useState } from 'react';
import { Project, type AccessVehicle } from '@/types/project';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { KeyRound, FileDown, Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { FileAttachmentRow } from './FileAttachmentRow';
import { filesApi } from '@/services/api';
import { normalizeAccessVehicles } from '@/services/access-vehicles';
import { generateAccessPermitPdf, ACCESS_DOC_LABELS, type AccessDocKind } from '@/services/access-permits-pdf-generator';

const ACCESS_DOC_KINDS: AccessDocKind[] = ['responsible_letter', 'responsible_order', 'employees_list', 'vehicles_request'];
type AccessField = 'works_responsible' | 'access_employees' | 'access_vehicles';
type AccessDraft = { works_responsible: string; access_employees: string; access_vehicles: AccessVehicle[] };
interface Props { project: Project; onProjectUpdate?: (updates: Partial<Project>) => void | Promise<Project | void>; }
const emptyVehicle = (): AccessVehicle => ({ make_model: '', plate: '', driver: '' });

export function AccessPermitsCard({ project, onProjectUpdate }: Props) {
  const prod = project.production;
  const responsible = prod.works_responsible ?? '';
  const employees = prod.access_employees ?? '';
  const vehicles = prod.access_vehicles;
  const docs = useMemo(() => ACCESS_DOC_KINDS.reduce<Record<string, boolean>>((result, key) => {
    const raw = prod.access_docs ?? {};
    result[key] = Boolean(raw[key] || raw[ACCESS_DOC_LABELS[key]]);
    return result;
  }, {}), [prod.access_docs]);
  const [busyKind, setBusyKind] = useState<AccessDocKind | null>(null);
  const [dirtyCount, setDirtyCount] = useState(0);
  const [draft, setDraft] = useState<AccessDraft>({
    works_responsible: responsible,
    access_employees: employees,
    access_vehicles: normalizeAccessVehicles(vehicles),
  });
  const dirtyFields = useRef<Set<AccessField>>(new Set());
  const draftProjectId = useRef(project.id);

  useEffect(() => {
    if (draftProjectId.current !== project.id) {
      draftProjectId.current = project.id;
      dirtyFields.current.clear();
      setDirtyCount(0);
    }
    setDraft((current) => ({
      works_responsible: dirtyFields.current.has('works_responsible') ? current.works_responsible : responsible,
      access_employees: dirtyFields.current.has('access_employees') ? current.access_employees : employees,
      access_vehicles: dirtyFields.current.has('access_vehicles') ? current.access_vehicles : normalizeAccessVehicles(vehicles),
    }));
  }, [project.id, responsible, employees, vehicles]);

  const markDirty = (field: AccessField) => {
    dirtyFields.current.add(field);
    setDirtyCount(dirtyFields.current.size);
  };
  const patchProd = (patch: Partial<typeof prod>) => onProjectUpdate?.({ production: patch } as Partial<Project>);
  const updateVehicle = (index: number, field: keyof AccessVehicle, value: string) => {
    markDirty('access_vehicles');
    setDraft((current) => ({ ...current, access_vehicles: current.access_vehicles.map((vehicle, i) => i === index ? { ...vehicle, [field]: value } : vehicle) }));
  };
  const saveFields = async (fields: AccessField[]): Promise<AccessDraft | null> => {
    if (!onProjectUpdate) { toast.error('Нет прав на сохранение данных проекта'); return null; }
    const updates = fields.reduce<Partial<AccessDraft>>((result, field) => ({ ...result, [field]: draft[field] }), {});
    try {
      const saved = await onProjectUpdate({ production: updates } as Partial<Project>);
      const savedProduction = saved && 'production' in saved ? saved.production : undefined;
      fields.forEach((field) => dirtyFields.current.delete(field));
      setDirtyCount(dirtyFields.current.size);
      const result = { ...draft, ...updates };
      if (savedProduction?.access_vehicles !== undefined) result.access_vehicles = normalizeAccessVehicles(savedProduction.access_vehicles);
      if (savedProduction?.works_responsible !== undefined) result.works_responsible = savedProduction.works_responsible;
      if (savedProduction?.access_employees !== undefined) result.access_employees = savedProduction.access_employees;
      setDraft((current) => ({ ...current, ...result }));
      return result;
    } catch { toast.error('Не удалось сохранить данные. Документ не сформирован.'); return null; }
  };
  const dependenciesFor = (kind: AccessDocKind): AccessField[] => kind === 'employees_list' ? ['access_employees'] : kind === 'vehicles_request' ? ['access_vehicles'] : kind === 'responsible_letter' ? ['works_responsible', 'access_employees'] : ['works_responsible'];
  const toggleDoc = (kind: AccessDocKind) => patchProd({ access_docs: { ...docs, [kind]: !docs[kind] } });
  const generate = async (kind: AccessDocKind) => {
    setBusyKind(kind);
    try {
      const saved = await saveFields(dependenciesFor(kind));
      if (!saved) return;
      const { blob, fileName } = generateAccessPermitPdf(kind, { requestNumber: project.request_number, clientName: project.client_name, clientInn: project.client_inn, address: project.address, objectTitle: project.title, worksResponsible: saved.works_responsible, employees: saved.access_employees, vehicles: saved.access_vehicles });
      const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = fileName; link.click(); URL.revokeObjectURL(url);
      const label = ACCESS_DOC_LABELS[kind];
      try { await filesApi.upload(project.id, new File([blob], fileName, { type: 'application/pdf' }), `access_doc_${label}`); } catch { /* local generation still succeeded */ }
      toggleDoc(kind);
      toast.success(`${label} сформирован`);
    } catch (error) { console.error('[AccessPermitsCard] generate failed', error); toast.error('Не удалось сформировать документ'); }
    finally { setBusyKind(null); }
  };

  return <div className="rounded-xl border border-border bg-card p-4 space-y-3">
    <div className="flex items-center gap-2"><KeyRound size={14} className="text-muted-foreground" /><h4 className="typo-section-label">Пропуска и допуски</h4><Badge variant="outline" className="ml-auto">{ACCESS_DOC_KINDS.filter((key) => docs[key]).length} из {ACCESS_DOC_KINDS.length}</Badge></div>
    <div><Label className="typo-descriptor">Ответственный за производство работ</Label><Input className="h-8 text-sm" value={draft.works_responsible} onChange={(e) => { markDirty('works_responsible'); setDraft({ ...draft, works_responsible: e.target.value }); }} placeholder="ФИО, должность" /></div>
    <div><Label className="typo-descriptor">Сотрудники на допуск</Label><Textarea className="min-h-[64px] resize-none text-sm" value={draft.access_employees} onChange={(e) => { markDirty('access_employees'); setDraft({ ...draft, access_employees: e.target.value }); }} placeholder="По одному ФИО в строке" /></div>
    <div className="space-y-2"><Label className="typo-descriptor">Автомобили на пропуск</Label>
      <div className="hidden grid-cols-[1fr_1fr_1fr_32px] gap-2 px-1 text-xs text-muted-foreground sm:grid"><span>Марка, модель</span><span>Госномер</span><span>Водитель</span><span /></div>
      {draft.access_vehicles.map((vehicle, index) => <div key={index} className="grid gap-2 rounded-lg border border-border p-2 sm:grid-cols-[1fr_1fr_1fr_32px] sm:border-0 sm:p-0"><Input aria-label={`Марка, модель автомобиля ${index + 1}`} value={vehicle.make_model} onChange={(e) => updateVehicle(index, 'make_model', e.target.value)} placeholder="Марка, модель" /><Input aria-label={`Госномер автомобиля ${index + 1}`} value={vehicle.plate} onChange={(e) => updateVehicle(index, 'plate', e.target.value)} placeholder="Госномер" /><Input aria-label={`Водитель автомобиля ${index + 1}`} value={vehicle.driver} onChange={(e) => updateVehicle(index, 'driver', e.target.value)} placeholder="Водитель" /><Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label={`Удалить автомобиль ${index + 1}`} disabled={draft.access_vehicles.length === 1} onClick={() => { markDirty('access_vehicles'); setDraft({ ...draft, access_vehicles: draft.access_vehicles.filter((_, i) => i !== index) }); }}><Trash2 size={14} /></Button></div>)}
      <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => { markDirty('access_vehicles'); setDraft({ ...draft, access_vehicles: [...draft.access_vehicles, emptyVehicle()] }); }}><Plus size={14} />Добавить автомобиль</Button>
    </div>
    <div className="flex items-center justify-between gap-2 border-t border-border pt-3"><p className="text-xs text-muted-foreground">Данные сохраняются только вручную или перед формированием документа.</p><Button variant="outline" size="sm" disabled={busyKind !== null || dirtyCount === 0} onClick={() => saveFields(['works_responsible', 'access_employees', 'access_vehicles'])}>Сохранить данные</Button></div>
    <div className="space-y-1.5">{ACCESS_DOC_KINDS.map((kind) => { const doc = ACCESS_DOC_LABELS[kind]; return <div key={kind} className="flex items-center gap-2"><div className="flex-1 min-w-0"><FileAttachmentRow name={doc} uploaded={!!docs[kind]} projectId={project.id} category={`access_doc_${doc}`} ext="pdf" onUpload={() => toggleDoc(kind)} onDelete={() => toggleDoc(kind)} /></div><Button variant="outline" size="sm" className="h-7 shrink-0 gap-1.5 text-xs" disabled={busyKind !== null} onClick={() => generate(kind)}>{busyKind === kind ? <Loader2 size={12} className="animate-spin" /> : <FileDown size={12} />}Сформировать</Button></div>; })}</div>
  </div>;
}
