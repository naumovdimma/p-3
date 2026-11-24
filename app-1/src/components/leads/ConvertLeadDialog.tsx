import { useEffect, useMemo, useState } from 'react';
import { Building2, Link2, Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { apiErrorMessage } from '@/lib/api-error';
import { leadConversionPlan } from '@/lib/lead-conversion';
import { systemShortLabel } from '@/lib/system-catalog';
import {
  getExplicitLeadProject,
  isProjectLinkedToAnotherLead,
  isProjectLinkedToLead,
} from '@/lib/lead-project-links';
import { convertLead } from '@/services/leads-data';
import { ObjectSearchSelect } from '@/components/objects/ObjectSearchSelect';
import { objectsApi, subscribeObjects } from '@/services/object-passports';
import { COLUMN_LABELS } from '@/types/kanban-guards';
import type { Lead } from '@/types/lead';
import type { Project } from '@/types/project';
import type { ObjectPassport } from '@/types/object-passport';

type ConversionMode = 'new' | 'existing';

const normText = (value?: string) =>
  (value || '').toLowerCase().replace(/[«»"'.,]/g, '').replace(/\s+/g, ' ').trim();
const normDigits = (value?: string) => (value || '').replace(/\D/g, '');

interface ConvertLeadDialogProps {
  lead: Lead | null;
  projects: Project[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConverted: (lead: Lead, project: Project) => void;
}

export function ConvertLeadDialog({
  lead, projects, open, onOpenChange, onConverted,
}: ConvertLeadDialogProps) {
  const [mode, setMode] = useState<ConversionMode>('new');
  const [search, setSearch] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [objects, setObjects] = useState<ObjectPassport[]>(() => objectsApi.list());
  const [objectId, setObjectId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode('new');
    setSearch('');
    setSelectedProjectId(null);
    setObjectId(null);
    setError(null);
  }, [open, lead?.id]);

  useEffect(() => {
    if (!open) return;
    void objectsApi.refresh().catch(() => {});
    return subscribeObjects(() => setObjects([...objectsApi.list()]));
  }, [open]);

  const linkedProject = useMemo(
    () => (lead ? getExplicitLeadProject(lead, projects) : undefined),
    [lead, projects],
  );

  const conversionPlan = useMemo(
    () => (lead ? leadConversionPlan(lead) : null),
    [lead],
  );

  /** Объект из реестра, который подходит лиду по адресу, ИНН или прямой ссылке. */
  const matchedObject = useMemo(() => {
    if (!lead) return undefined;
    if (lead.object_id) {
      const linked = objects.find(object => String(object.id) === String(lead.object_id));
      if (linked) return linked;
    }
    const address = normText(lead.client_address);
    if (address) {
      const byAddress = objects.find(object => normText(object.address) === address);
      if (byAddress) return byAddress;
    }
    const inn = normDigits(lead.client_inn);
    if (inn) {
      return objects.find(object => object.client_inn && normDigits(object.client_inn) === inn);
    }
    return undefined;
  }, [lead, objects]);

  useEffect(() => {
    if (!open || objectId) return;
    if (matchedObject) setObjectId(matchedObject.id);
  }, [open, matchedObject, objectId]);

  const candidateProjects = useMemo(() => {
    if (!lead) return [];
    return projects.filter(project =>
      isProjectLinkedToLead(project, lead) && !isProjectLinkedToAnotherLead(project, lead));
  }, [lead, projects]);

  const availableProjects = useMemo(() => {
    if (!lead) return [];
    const query = search.trim().toLowerCase();
    const pool = [
      ...candidateProjects,
      ...projects.filter(project => !candidateProjects.some(candidate => candidate.id === project.id)),
    ];
    const seen = new Set<string>();

    return pool.filter(project => {
      if (seen.has(project.id) || isProjectLinkedToAnotherLead(project, lead)) return false;
      seen.add(project.id);
      if (!query) return true;
      return [
        project.title,
        project.request_number,
        project.client_name,
        project.client_inn,
        project.client_phone,
      ].join(' ').toLowerCase().includes(query);
    }).slice(0, 30);
  }, [candidateProjects, lead, projects, search]);

  if (!lead) return null;

  const hasLinkedProject = Boolean(lead.project_id || linkedProject);
  const selectedProject = availableProjects.find(project => project.id === selectedProjectId);
  const canSubmit = hasLinkedProject
    ? true
    : mode === 'new' || Boolean(selectedProjectId);
  const primaryLabel = saving
    ? 'Сохранение…'
    : hasLinkedProject
      ? 'Перевести в «Сконвертирован»'
      : mode === 'new'
        ? 'Создать проект'
        : 'Привязать проект';

  const objectHint = objectId
    ? 'Проект будет привязан к этому объекту.'
    : lead.client_address?.trim()
      ? 'Подходящего объекта в реестре нет — создадим его по адресу лида и привяжем к проекту.'
      : 'У лида нет адреса: объект можно будет привязать в карточке проекта.';

  const objectPicker = (
    <div className="space-y-1.5">
      <div className="text-xs font-medium">Объект проекта</div>
      <ObjectSearchSelect
        value={objectId ? [objectId] : []}
        onChange={ids => { setObjectId(ids[0] ?? null); setError(null); }}
        multiple={false}
        placeholder="Найти объект по адресу, заказчику, ИНН или ТУ"
      />
      <p className="text-xs text-muted-foreground">{objectHint}</p>
    </div>
  );

  const confirm = async () => {
    if (saving) return;
    if (!canSubmit) {
      setError('Выберите проект из списка');
      return;
    }

    const targetProjectId = hasLinkedProject
      ? (linkedProject?.id ?? (lead.project_id ? String(lead.project_id) : undefined))
      : (mode === 'existing' ? selectedProjectId ?? undefined : undefined);
    // У выбранного проекта уже может быть свой объект — авто-подбор из лида его не подменяет.
    const targetProject = targetProjectId
      ? projects.find(project => project.id === targetProjectId) ?? linkedProject
      : undefined;
    const submitObjectId = targetProject?.object_id ? undefined : (objectId ?? undefined);

    setSaving(true);
    setError(null);
    try {
      const result = await convertLead(lead.id, targetProjectId, submitObjectId);
      onConverted(result.lead, result.project);
      const linkedObject = result.conversion?.object;
      toast.success(
        hasLinkedProject
          ? 'Статус лида обновлён'
          : mode === 'existing'
            ? 'Лид привязан к проекту'
            : 'Лид сконвертирован в проект',
        {
          description: [
            `${result.project.request_number} · ${result.project.title} · ${COLUMN_LABELS[result.project.column]}`,
            linkedObject?.address
              ? `${linkedObject.created ? 'объект создан' : 'объект'}: ${linkedObject.address}`
              : null,
          ].filter(Boolean).join(' · '),
        },
      );
      onOpenChange(false);
    } catch (e) {
      setError(apiErrorMessage(e, 'Не удалось конвертировать лид. Повторите попытку.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>
            {hasLinkedProject ? 'Лид уже связан с проектом' : 'Конвертировать лид в проект'}
          </DialogTitle>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          <p className="text-sm text-muted-foreground">
            Конвертация — это перевод лида в проект. При создании проекта контакты, адрес и
            направления работ переносятся в карточку и анкету, а КП формируется уже в проекте.
            Лид остаётся связанным с проектом со статусом «Сконвертирован».
          </p>

          {hasLinkedProject ? (
            <>
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <div className="text-sm font-medium">
                  {linkedProject?.title ?? `Проект №${lead.project_id}`}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {linkedProject
                    ? `${linkedProject.request_number} · ${linkedProject.client_name}`
                    : 'Проект уже привязан к этому лиду'}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Новый проект создаваться не будет. Подтверждение только переведёт статус лида
                в «Сконвертирован».
              </p>
              {linkedProject && !linkedProject.object_id && (
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  {objectPicker}
                </div>
              )}
            </>
          ) : (
            <>
              <div role="radiogroup" aria-label="Способ конвертации" className="grid gap-2">
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === 'new'}
                  onClick={() => { setMode('new'); setError(null); }}
                  className={cn(
                    'flex items-start gap-3 rounded-lg border p-3 text-left transition-colors',
                    mode === 'new' ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'hover:bg-muted/40',
                  )}
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Plus size={16} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">Создать новый проект</span>
                    <span className="block text-xs text-muted-foreground">
                      Новая карточка проекта с данными клиента
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === 'existing'}
                  onClick={() => { setMode('existing'); setError(null); }}
                  className={cn(
                    'flex items-start gap-3 rounded-lg border p-3 text-left transition-colors',
                    mode === 'existing' ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'hover:bg-muted/40',
                  )}
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    <Link2 size={16} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">Привязать существующий проект</span>
                    <span className="block text-xs text-muted-foreground">
                      Если проект для этого клиента уже создан вручную
                    </span>
                  </span>
                </button>
              </div>

              {mode === 'new' ? (
                <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{lead.client_name}</div>
                      <div className="text-xs text-muted-foreground">
                        Новый проект на этапе «{conversionPlan?.columnLabel ?? 'Заявка'}»
                      </div>
                    </div>
                    <Badge variant="outline" className="shrink-0">
                      <Building2 size={12} className="mr-1" />
                      Проект
                    </Badge>
                  </div>
                  <div className="space-y-0.5 text-xs text-muted-foreground">
                    {lead.client_phone && <div>Телефон: {lead.client_phone}</div>}
                    {lead.client_email && <div>Email: {lead.client_email}</div>}
                    {lead.client_address
                      ? <div>Адрес: {lead.client_address}</div>
                      : <div>Адрес не указан — его можно будет добавить в карточке проекта.</div>}
                  </div>
                  <div className="border-t border-border pt-2">
                    {objectPicker}
                  </div>
                  <dl className="space-y-1 border-t border-border pt-2 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <dt className="shrink-0 text-muted-foreground">Системы на объекте</dt>
                      <dd className="text-right font-medium">
                        {conversionPlan && conversionPlan.systems.length > 0
                          ? conversionPlan.systems.map(systemShortLabel).join(', ')
                          : 'не выбраны — добавим в проекте'}
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <dt className="shrink-0 text-muted-foreground">Анкета проекта</dt>
                      <dd className="text-right font-medium">
                        {conversionPlan?.needsSurvey
                          ? 'контакты, адрес, обследование'
                          : 'контакты и адрес'}
                      </dd>
                    </div>
                  </dl>
                  {conversionPlan?.serviceDirections.includes('maintenance') && (
                    <p className="text-xs text-muted-foreground">
                      Техническое обслуживание — услуга, отдельной системой не переносится:
                      её оформляют в проекте.
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <Input
                    aria-label="Поиск проекта"
                    placeholder="Название, номер, ИНН или телефон"
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                  />
                  {!search && candidateProjects.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Сначала показаны проекты с совпадающими контактами.
                    </p>
                  )}
                  <div className="max-h-[220px] divide-y divide-border overflow-y-auto rounded-lg border border-border">
                    {availableProjects.length === 0 ? (
                      <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                        Проекты не найдены
                      </p>
                    ) : availableProjects.map(project => {
                      const selected = selectedProjectId === project.id;
                      return (
                        <button
                          key={project.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => { setSelectedProjectId(project.id); setError(null); }}
                          className={cn(
                            'flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors',
                            selected ? 'bg-primary/5' : 'hover:bg-muted/50',
                          )}
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium">{project.title}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {project.request_number} · {project.client_name}
                            </span>
                          </span>
                          <Badge variant="outline" className="shrink-0 text-[11px]">
                            {COLUMN_LABELS[project.column]}
                          </Badge>
                        </button>
                      );
                    })}
                  </div>
                  {selectedProject && (
                    <p className="text-xs text-muted-foreground">
                      Выбран проект {selectedProject.request_number}. Лид будет связан с ним.
                    </p>
                  )}
                </div>
              )}
            </>
          )}

          {error && (
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Отмена
          </Button>
          <Button onClick={() => void confirm()} disabled={saving || !canSubmit}>
            {saving && <Loader2 size={14} className="mr-1.5 animate-spin" />}
            {primaryLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
