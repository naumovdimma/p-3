import { useState, useEffect, useCallback } from 'react';
import { Project, Employee, EmployeeRole } from '@/types/project';
import { employeesApi, assigneesApi } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { User, Mail, Phone, X, Loader2, HelpCircle, FileDown } from 'lucide-react';
import { toast } from 'sonner';
import { HelpRequestModal } from './HelpRequestModal';
import { useRole } from '@/contexts/RoleContext';
import { downloadCrewListPdf, type CrewMember } from '@/services/crew-list-pdf-generator';

interface TeamTabProps {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

const ROLE_LABELS: Record<string, string> = {
  head_manager: 'Главный менеджер',
  object_manager: 'Менеджер объекта',
  engineer: 'Инженер',
  designer: 'Проектировщик',
  supply: 'Снабжение',
  accountant: 'Бухгалтер',
  tender_specialist: 'Тендерный специалист',
  commissioning_engineer: 'Инженер ПНР',
  service_engineer: 'Сервисная служба',
  installation_team: 'Монтажная бригада',
};

// Map role_slot to employee primary_role for filtering candidates
const ROLE_SLOT_TO_PRIMARY: Record<string, string[]> = {
  head_manager: ['head_manager', 'object_manager', 'director', 'deputy_director'],
  object_manager: ['object_manager', 'head_manager'],
  engineer: ['engineer', 'tech_director'],
  designer: ['designer'],
  supply: ['supply'],
  accountant: ['accountant', 'chief_accountant'],
  tender_specialist: ['tender_specialist', 'head_manager', 'deputy_director'],
  commissioning_engineer: ['commissioning_engineer', 'engineer', 'tech_director'],
  service_engineer: ['service_engineer', 'engineer'],
  installation_team: ['installation_team', 'engineer'],
};

interface AssigneeRecord {
  id: string;
  employee_id: string;
  role_slot: string;
  employee?: Employee;
}

export function TeamTab({ project, onProjectUpdate }: TeamTabProps) {
  const { role: currentRole } = useRole();
  const canManage = currentRole === 'director' || currentRole === 'deputy_director';
  const roles = Object.keys(ROLE_LABELS) as string[];
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [assignees, setAssignees] = useState<AssigneeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [assigningRole, setAssigningRole] = useState<string | null>(null);
  const [savingRole, setSavingRole] = useState<string | null>(null);
  const [helpTarget, setHelpTarget] = useState<{ name: string; role: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [emps, assigns] = await Promise.all([
        employeesApi.getAll(),
        assigneesApi.getByProject(project.id),
      ]);
      setEmployees(emps);
      setAssignees(assigns.map((a: any) => ({
        id: String(a.id),
        employee_id: String(a.employee_id),
        role_slot: a.role_slot,
        employee: a.employee ? {
          id: String(a.employee.id),
          name: a.employee.name,
          role: a.employee.role || a.employee.primary_role,
          email: a.employee.email || '',
          phone: a.employee.phone || '',
          avatar: a.employee.avatar,
        } : undefined,
      })));
    } catch (e) {
      console.warn('[TeamTab] Failed to load data', e);
    } finally {
      setLoading(false);
    }
  }, [project.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const getAssigneeForRole = (role: string): AssigneeRecord | undefined => {
    return assignees.find(a => a.role_slot === role);
  };

  const getEmployeeForRole = (role: string): Employee | undefined => {
    const assignee = getAssigneeForRole(role);
    if (assignee?.employee) return assignee.employee;
    // Fallback to project.assignees
    return project.assignees[role as keyof typeof project.assignees];
  };

  const getCandidates = (role: string): Employee[] => {
    const primaryRoles = ROLE_SLOT_TO_PRIMARY[role] || [role];
    const assignedIds = new Set(assignees.map(a => a.employee_id));
    // Show all employees matching the role, even if assigned elsewhere
    return employees.filter(e => primaryRoles.includes(e.role));
  };

  const handleAssign = async (roleSlot: string, employeeId: string) => {
    setSavingRole(roleSlot);
    try {
      // Remove existing assignment for this role slot
      const existing = getAssigneeForRole(roleSlot);
      if (existing) {
        await assigneesApi.remove(existing.id);
      }
      await assigneesApi.assign(project.id, employeeId, roleSlot);
      toast.success('Сотрудник назначен');
      setAssigningRole(null);
      await loadData();
    } catch (e) {
      console.warn('[TeamTab] Failed to assign', e);
      toast.error('Ошибка назначения');
    } finally {
      setSavingRole(null);
    }
  };

  const handleRemove = async (roleSlot: string) => {
    const existing = getAssigneeForRole(roleSlot);
    if (!existing) return;
    setSavingRole(roleSlot);
    try {
      await assigneesApi.remove(existing.id);
      toast.success('Назначение снято');
      await loadData();
    } catch (e) {
      console.warn('[TeamTab] Failed to remove', e);
      toast.error('Ошибка');
    } finally {
      setSavingRole(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8 text-muted-foreground gap-2">
        <Loader2 size={16} className="animate-spin" /> Загрузка команды…
      </div>
    );
  }

  const buildCrew = (): CrewMember[] => {
    const crew: CrewMember[] = [];
    const seen = new Set<string>();
    roles.forEach(role => {
      const emp = getEmployeeForRole(role);
      if (!emp?.id) return;
      const key = `${emp.id}:${role}`;
      if (seen.has(key)) return;
      seen.add(key);
      crew.push({
        role: ROLE_LABELS[role],
        name: emp.name,
        phone: emp.phone || '—',
        email: emp.email || '—',
      });
    });
    return crew;
  };

  const handleDownloadCrewList = () => {
    const crew = buildCrew();
    if (crew.length === 0) {
      toast.error('Сначала назначьте сотрудников на проект');
      return;
    }
    downloadCrewListPdf(project, crew);
    toast.success('Документ о составе команды сформирован');
  };

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3 p-4 rounded-xl border border-border bg-card">
        <div className="min-w-0">
          <p className="typo-text font-medium">Документ о составе команды</p>
          <p className="typo-descriptor text-muted-foreground mt-0.5">
            PDF со списком сотрудников проекта — для передачи заказчику и оформления допуска на объект.
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5 shrink-0" onClick={handleDownloadCrewList}>
          <FileDown size={14} /> Скачать PDF
        </Button>
      </div>

      {roles.map(role => {
        const emp = getEmployeeForRole(role);
        const candidates = getCandidates(role);
        const isAssigning = assigningRole === role;
        const isSaving = savingRole === role;

        return (
          <div key={role} className="group p-4 rounded-xl bg-muted/20 border border-border/60 hover:border-border transition-colors">
            {isSaving ? (
              <div className="flex items-center gap-2 py-2 text-muted-foreground">
                <Loader2 size={14} className="animate-spin" /> Сохранение…
              </div>
            ) : emp && !isAssigning ? (
              <div>
                <div className="flex items-start gap-3">
                  <div
                    className="w-10 h-10 rounded-full bg-accent flex items-center justify-center font-medium text-accent-foreground shrink-0"
                    style={{ fontSize: '14px' }}
                  >
                    {emp.name.split(' ').filter((_, i) => i < 2).map(n => n[0]).join('')}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="typo-section-label mb-0.5">{ROLE_LABELS[role]}</p>
                    <p className="typo-text font-medium truncate">{emp.name}</p>
                  </div>
                  {canManage && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={() => handleRemove(role)}
                    >
                      <X size={14} />
                    </Button>
                  )}
                </div>

                {(emp.email || emp.phone) && (
                  <div className="mt-3 pl-[52px] space-y-1.5">
                    {emp.email && (
                      <div className="flex items-center gap-2 typo-descriptor text-muted-foreground">
                        <Mail size={13} className="shrink-0" />
                        <span className="truncate">{emp.email}</span>
                      </div>
                    )}
                    {emp.phone && (
                      <div className="flex items-center gap-2 typo-descriptor text-muted-foreground">
                        <Phone size={13} className="shrink-0" /> {emp.phone}
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-3 pt-3 pl-[52px] border-t border-border/50 flex items-center gap-1">
                  {canManage && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-muted-foreground hover:text-foreground"
                      onClick={() => setAssigningRole(role)}
                    >
                      Сменить
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 gap-1 text-muted-foreground hover:text-foreground"
                    onClick={() => setHelpTarget({ name: emp.name, role })}
                  >
                    <HelpCircle size={14} /> Запросить помощь
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="typo-section-label mb-1">{ROLE_LABELS[role]}</p>
                {!canManage ? (
                  <span className="typo-descriptor italic text-muted-foreground">
                    Не назначено
                  </span>
                ) : candidates.length > 0 ? (
                  <Select
                    onValueChange={(val) => handleAssign(role, val)}
                    value=""
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Выберите сотрудника" />
                    </SelectTrigger>
                    <SelectContent>
                      {candidates.map(c => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name} {c.email ? `(${c.email})` : ''} — {ROLE_LABELS[c.role] || c.role}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="typo-descriptor italic text-muted-foreground">
                    Нет доступных сотрудников для этой роли
                  </span>
                )}
                {isAssigning && (
                  <Button variant="ghost" size="sm" className="h-7" onClick={() => setAssigningRole(null)}>
                    Отмена
                  </Button>
                )}
                {!isAssigning && !emp && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1 text-muted-foreground"
                    onClick={() => setAssigningRole(role)}
                  >
                    <User size={14} /> Назначить
                  </Button>
                )}
              </div>
            )}
          </div>
        );
      })}

      {helpTarget && (
        <HelpRequestModal
          open={!!helpTarget}
          onClose={() => setHelpTarget(null)}
          employeeName={helpTarget.name}
          employeeRole={helpTarget.role}
          projectId={project.id}
          projectStage={project.column || 'incoming'}
        />
      )}
    </div>
  );
}
