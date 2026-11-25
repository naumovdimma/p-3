import { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from '@/lib/router-compat';
import { Project, KanbanColumn, Employee, ProjectClosure } from '@/types/project';
import { projectsApi, employeesApi, timelineApi } from '@/services/api';
import { commentsApi, leadsApi } from '@/services/api-extended';
import { COLUMN_LABELS } from '@/types/kanban-guards';
import { KanbanColumnComponent } from './KanbanColumn';
import { ProjectSheet } from '../project/ProjectSheet';
import { KanbanToolbar, KanbanFilters, SortKey, emptyFilters, applyFilters, applySort } from './KanbanToolbar';
import { NewRequestModal } from './NewRequestModal';
import { useRole } from '@/contexts/RoleContext';
import { useAuth } from '@/contexts/AuthContext';
import { canCreateProject, canEditProject, getProjectAccessMode } from '@/lib/permissions';
import { createLatestResponseGuard } from '@/lib/update-sequence';
import { Eye, MessageSquare } from 'lucide-react';
import { toast } from 'sonner';

const ALL_COLUMNS: KanbanColumn[] = ['incoming', 'sales_quiz', 'cp_approval', 'supply', 'installation', 'mounting', 'commissioning', 'handover_112', 'documents', 'maintenance', 'completed', 'cancelled', 'archived'];
const AGENT_COLUMNS: KanbanColumn[] = ['incoming', 'sales_quiz', 'cp_approval', 'supply'];

const normalizeText = (value: unknown) => String(value ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const normalizePhone = (value: unknown) => String(value ?? '').replace(/\D/g, '');

const isLeadLinkedToProject = (lead: any, project: Project) => {
  if (lead?.project_id != null && String(lead.project_id) === String(project.id)) return true;
  if ((project as Project & { lead_id?: string | number }).lead_id != null && String((project as Project & { lead_id?: string | number }).lead_id) === String(lead?.id)) return true;

  const leadPhone = normalizePhone(lead?.client_phone ?? lead?.phone);
  const projectPhone = normalizePhone(project.client_phone);
  const phoneMatch = leadPhone.length >= 7 && leadPhone === projectPhone;

  const leadAddress = normalizeText(lead?.client_address ?? lead?.address);
  const projectAddress = normalizeText(project.address);
  const addressMatch = leadAddress.length >= 6 && leadAddress === projectAddress;

  const leadName = normalizeText(lead?.client_name ?? lead?.name);
  const projectName = normalizeText(project.client_name);
  const nameMatch = leadName.length >= 3 && leadName === projectName;

  return (phoneMatch && (addressMatch || nameMatch)) || (addressMatch && nameMatch);
};

export function KanbanBoard() {
  const { role } = useRole();
  const { user } = useAuth();
  const isAgent = role === 'agent';
  const canCreate = canCreateProject(role);
  const canEdit = canEditProject(role);
  // Используется только для выбора колонок и общего баннера. Per-project gating
  // считается через getProjectAccessMode(role, project) для каждой карточки.
  const columns = isAgent ? AGENT_COLUMNS : ALL_COLUMNS;

  const [searchParams, setSearchParams] = useSearchParams();
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [scrollToComments, setScrollToComments] = useState(false);
  const [draggedProject, setDraggedProject] = useState<Project | null>(null);
  const [filters, setFilters] = useState<KanbanFilters>(emptyFilters);
  const projectUpdateQueue = useRef(Promise.resolve());
  const projectUpdateGuard = useRef(createLatestResponseGuard());
  const selectedProjectIdRef = useRef<string | null>(null);
  selectedProjectIdRef.current = selectedProject?.id ?? null;
  const [sortKey, setSortKey] = useState<SortKey>('priority');
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  // Лиды агента. null = ещё не загружено
  const [agentLeads, setAgentLeads] = useState<any[] | null>(null);


  useEffect(() => {
    setProjectsLoading(true);
    setProjectsError(null);
    projectsApi.getAll()
      .then(setProjects)
      .catch((error: unknown) => {
        setProjectsError(error instanceof Error ? error.message : 'Не удалось загрузить проекты.');
      })
      .finally(() => setProjectsLoading(false));
    employeesApi.getAll()
      .then(list => setEmployees(list.filter(e => e.is_active !== false)))
      .catch(() => {});
  }, []);

  // Для агента: подгрузить его лиды и собрать project_ids
  useEffect(() => {
    if (!isAgent) { setAgentLeads(null); return; }
    leadsApi.getAll()
      .then((leads: any[]) => {
        const myLeads = leads.filter(l => {
          if (user?.id != null && l.agent_user_id != null) {
            return Number(l.agent_user_id) === Number(user.id);
          }
          // Fallback по имени, если agent_user_id не проставлен
          return user?.name && l.agent && String(l.agent).toLowerCase() === String(user.name).toLowerCase();
        });
        setAgentLeads(myLeads);
      })
      .catch(() => setAgentLeads([]));
  }, [isAgent, user?.id, user?.name]);

  // Fetch comment counts for all projects (single batch request)
  useEffect(() => {
    if (projects.length === 0) return;
    commentsApi.getCounts(projects.map(p => p.id)).then(setCommentCounts).catch(() => {});
  }, [projects]);

  // Open project from URL query param ?project=ID
  useEffect(() => {
    const projectId = searchParams.get('project');
    if (projectId && projects.length > 0) {
      const project = projects.find(p => String(p.id) === projectId);
      if (project) {
        setSelectedProject(project);
        setSheetOpen(true);
      }
      setSearchParams({}, { replace: true });
    }
  }, [projects, searchParams, setSearchParams]);

  // Видимые проекты: для агента — только связанные с его лидами и на 1-2 этапах
  const visibleProjects = useMemo(() => {
    if (!isAgent) return projects;
    if (agentLeads === null) return [];
    return projects.filter(p =>
      agentLeads.some(lead => isLeadLinkedToProject(lead, p)) &&
      AGENT_COLUMNS.includes(p.column)
    );
  }, [projects, isAgent, agentLeads]);

  const filtered = useMemo(() => applyFilters(visibleProjects, filters), [visibleProjects, filters]);
  const sorted = useMemo(() => applySort(filtered, sortKey), [filtered, sortKey]);


  const handleDragStart = (_e: React.DragEvent, project: Project) => {
    // Запрещаем тащить карточки, в которых у роли нет full-доступа.
    if (getProjectAccessMode(role, project) !== 'full') return;
    setDraggedProject(project);
  };

  const handleDrop = (_e: React.DragEvent, targetColumn: KanbanColumn) => {
    if (!draggedProject || draggedProject.column === targetColumn) {
      setDraggedProject(null);
      return;
    }

    const fromCol = draggedProject.column;
    setProjects(prev =>
      prev.map(p =>
        p.id === draggedProject.id ? { ...p, column: targetColumn } : p
      )
    );
    projectsApi.updateColumn(draggedProject.id, targetColumn);
    timelineApi.create({
      project_id: Number(draggedProject.id),
      action: `Перемещён в «${COLUMN_LABELS[targetColumn]}»`,
      from_column: fromCol,
      to_column: targetColumn,
      user_name: 'Система',
    }).catch(() => {});
    setDraggedProject(null);
  };

  const handleOpenProject = (project: Project) => {
    setSelectedProject(project);
    setSheetOpen(true);
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="px-4 md:px-6 pt-4">
        <p className="typo-descriptor">{visibleProjects.length} проектов в работе</p>
      </div>

      <KanbanToolbar
        filters={filters}
        onFiltersChange={setFilters}
        sortKey={sortKey}
        onSortChange={setSortKey}
        employees={employees}
        totalCount={visibleProjects.length}
        filteredCount={filtered.length}
      >
        {canCreate && (
          <NewRequestModal
            employees={employees}
            projects={projects}
            onCreated={async (project) => {
              // Persist first: the card must appear once, with the server id,
              // so edits right after creation hit an existing project.
              const saved = await projectsApi.create(project);
              setProjects(prev => [...prev.filter(p => p.id !== saved.id), saved]);
              timelineApi.create({
                project_id: Number(saved.id),
                action: 'Заявка создана',
                to_column: 'incoming',
                user_name: 'Система',
              }).catch(() => {});
              return saved;
            }}
          />
        )}
      </KanbanToolbar>

      {projectsError && (
        <div role="alert" className="mx-4 md:mx-6 mb-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-3 typo-descriptor text-destructive">
          <p className="font-medium">Не удалось загрузить проекты</p>
          <p className="mt-1">{projectsError}</p>
          <button
            type="button"
            className="mt-2 underline underline-offset-2"
            onClick={() => window.location.reload()}
          >
            Повторить
          </button>
        </div>
      )}

      {isAgent ? (
        <div className="mx-4 md:mx-6 mb-2 flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/40 border border-border/60 typo-descriptor text-muted-foreground">
          <Eye size={14} className="shrink-0" />
          <span>Режим просмотра: показаны только проекты по вашим лидам до этапа «Заключение договора» включительно.</span>
        </div>
      ) : !canEdit && (
        <div className="mx-4 md:mx-6 mb-2 flex items-start gap-2 px-3 py-2 rounded-lg bg-muted/40 border border-border/60 typo-descriptor text-muted-foreground">
          <MessageSquare size={14} className="mt-0.5 shrink-0" />
          <span>
            Режим участия: вы видите проекты, можете комментировать, прикреплять файлы и выполнять задачи.
            Создание и перенос проектов между этапами доступны директору, заму, главному менеджеру и менеджеру объекта.
          </span>
        </div>
      )}

      <div className="flex gap-3 px-3 md:px-4 pb-4 overflow-x-auto flex-1 min-h-0 overflow-y-hidden scrollbar-thin">
        {!projectsError && !projectsLoading && columns.map(col => (
          <KanbanColumnComponent
            key={col}
            column={col}
            projects={sorted.filter(p => p.column === col)}
            commentCounts={commentCounts}
            onOpen={handleOpenProject}
            onDragStart={handleDragStart}
            onDrop={handleDrop}
            onCommentClick={(project) => {
              setSelectedProject(project);
              setScrollToComments(true);
              setSheetOpen(true);
            }}
          />
        ))}
      </div>

      <ProjectSheet
        project={selectedProject}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        accessMode={selectedProject ? getProjectAccessMode(role, selectedProject) : 'view'}
        scrollToComments={scrollToComments}
        onScrollToCommentsDone={() => setScrollToComments(false)}
        onProjectUpdate={async (updates) => {
          if (!selectedProject) return;
          const projectId = selectedProject.id;
          const updateToken = projectUpdateGuard.current.next();
          const updated = {
            ...selectedProject,
            ...updates,
            ...(updates.production
              ? { production: { ...selectedProject.production, ...updates.production } }
              : {}),
          };
          setSelectedProject(updated);
          setProjects(prev => prev.map(p => p.id === projectId ? updated : p));
          try {
            // Preserve ordering in the UI as well as in the server merge.
            // This prevents a late refresh from replacing the latest draft.
            const result = projectUpdateQueue.current.then(() => projectsApi.update(projectId, updates));
            projectUpdateQueue.current = result.then(() => undefined, () => undefined);
            const fresh = await result;
            // Пока запрос был в пути, пользователь мог изменить проект ещё раз
            // (например, добить год в поле даты). Ответ на устаревший запрос
            // не применяем, иначе он откатит свежее значение.
            if (
              !projectUpdateGuard.current.isLatest(updateToken)
              || selectedProjectIdRef.current !== projectId
            ) {
              return fresh;
            }
            setSelectedProject(fresh);
            setProjects(prev => prev.map(p => p.id === fresh.id ? fresh : p));
            return fresh;
          } catch (e) {
            console.error('[KanbanBoard] Failed to persist project update', e);
            toast.error('Не удалось сохранить изменения проекта. Проверьте соединение и повторите попытку.');
            throw e;
          }
        }}
        onMoveToColumn={(projectId, column) => {
          const fromCol = selectedProject?.column;
          setProjects(prev => prev.map(p => p.id === projectId ? { ...p, column } : p));
          if (selectedProject?.id === projectId) {
            setSelectedProject(prev => prev ? { ...prev, column } : prev);
          }
          projectsApi.updateColumn(projectId, column);
          timelineApi.create({
            project_id: Number(projectId),
            action: `Перемещён в «${COLUMN_LABELS[column]}»`,
            from_column: fromCol,
            to_column: column,
            user_name: 'Система',
          }).catch(() => {});
        }}
        onCloseProject={async (projectId, closure) => {
          const current = projects.find(p => p.id === projectId);
          if (!current) throw new Error('Проект не найден');

          // Projects without future contact go to the dedicated archive. Other
          // closed projects retain their business outcome lane.
          const column: KanbanColumn = closure.future_cooperation === 'no'
            ? 'archived'
            : closure.disposition === 'work_completed' ? 'completed' : 'cancelled';
          const updated = await projectsApi.update(projectId, {
            column,
            aftercare: { ...current.aftercare, closure },
          });
          setProjects(prev => prev.map(p => p.id === projectId ? updated : p));
          setSelectedProject(null);
          setSheetOpen(false);

          await timelineApi.create({
            project_id: Number(projectId),
            action: `Проект завершён (${closure.disposition === 'work_completed' ? 'работы/договор завершены' : 'сделка не состоялась'}; ${closure.future_cooperation === 'possible' ? 'возможно дальнейшее сотрудничество' : 'архив без дальнейшего контакта'}): ${closure.reason}`,
            from_column: current.column,
            to_column: column,
            user_name: user?.name || 'Пользователь',
          }).catch(() => {});
        }}
      />
    </div>
  );
}
