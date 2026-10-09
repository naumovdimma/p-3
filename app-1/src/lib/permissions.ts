import type { UserRole } from '@/contexts/RoleContext';
import type { Project, KanbanColumn } from '@/types/project';

/**
 * Three access modes for a project card:
 *  - `full`       — может редактировать поля, двигать этапы, дедлайны, закрывать.
 *                   Также комментировать, прикреплять файлы, выполнять задачи.
 *  - `contribute` — read-only по структуре проекта (нельзя двигать этапы / редактировать
 *                   поля / дедлайны / закрывать), НО можно комментировать, прикреплять
 *                   файлы и выполнять задачи, назначенные на свою роль.
 *  - `view`       — полный read-only. Только просмотр.
 */
export type ProjectAccessMode = 'full' | 'contribute' | 'view';

/**
 * Базовая роле-матрица.
 * Полный доступ: руководство и менеджеры объекта/главные.
 * Просмотр: agent (внешний пользователь).
 * Все остальные исполнители — contribute.
 */
export const PROJECT_EDITORS: UserRole[] = [
  'director',
  'deputy_director',
  'head_manager',
  'object_manager',
];

export const PROJECT_CREATORS: UserRole[] = [...PROJECT_EDITORS];

const VIEW_ONLY_ROLES: UserRole[] = ['agent'];

const ROLE_BASE_MODE: Record<UserRole, ProjectAccessMode> = {
  director: 'full',
  deputy_director: 'full',
  head_manager: 'full',
  object_manager: 'full',
  admin: 'full',

  agent: 'view',

  // Все остальные — contribute (комменты + файлы + задачи, без перемещения этапов)
  tech_director: 'contribute',
  engineer: 'contribute',
  designer: 'contribute',
  supply: 'contribute',
  tender_specialist: 'contribute',
  commissioning_engineer: 'contribute',
  service_engineer: 'contribute',
  installation_team: 'contribute',
  chief_accountant: 'contribute',
  accountant: 'contribute',
};

/**
 * Stage / state overrides.
 * Применяются ПОСЛЕ базовой роли. Если для пары (column|state, role) override не задан —
 * используется базовый mode.
 *
 * TODO: позже подменять/мерджить с правилами из Справочников (admin UI).
 *       Хелпер getProjectAccessMode() — единственная точка входа, так что замена будет точечной.
 */
type AccessOverrides = Partial<Record<UserRole, ProjectAccessMode>>;

const STAGE_ACCESS_OVERRIDES: Partial<Record<KanbanColumn, AccessOverrides>> = {
  // На «Закрывающих документах» полный контроль только у бухгалтерии и руководства.
  // Менеджерам/инженерам/снабжению — contribute (могут видеть, комментировать, файлы),
  // но не двигать дальше.
  documents: {
    chief_accountant: 'full',
    accountant: 'full',
    head_manager: 'contribute',
    object_manager: 'contribute',
    engineer: 'contribute',
    designer: 'contribute',
    supply: 'contribute',
    tender_specialist: 'contribute',
    commissioning_engineer: 'contribute',
    service_engineer: 'contribute',
    installation_team: 'contribute',
    tech_director: 'contribute',
  },
};

const CLOSED_COLUMNS: KanbanColumn[] = ['cancelled', 'archived'];

export function canCreateProject(role: UserRole | null | undefined): boolean {
  if (!role) return false;
  if (role === 'admin') return true;
  return PROJECT_CREATORS.includes(role);
}

export function canEditProject(role: UserRole | null | undefined): boolean {
  if (!role) return false;
  if (role === 'admin') return true;
  return PROJECT_EDITORS.includes(role);
}

/**
 * Главный хелпер. Возвращает уровень доступа конкретной роли к конкретному проекту
 * с учётом этапа и закрытости.
 */
export function getProjectAccessMode(
  role: UserRole | null | undefined,
  project: Pick<Project, 'column'> & { is_closed?: boolean | null },
): ProjectAccessMode {
  if (!role) return 'view';

  // Закрытый/отменённый проект — view для всех, кроме director/admin.
  const isClosed = project.is_closed === true || CLOSED_COLUMNS.includes(project.column);
  if (isClosed && role !== 'director' && role !== 'admin') {
    return 'view';
  }

  // Stage override имеет приоритет над базовой ролью.
  const override = STAGE_ACCESS_OVERRIDES[project.column]?.[role];
  if (override) return override;

  // Жёстко view-only роли всегда view, даже если stage override это переопределяет
  // (но мы их не указываем выше, так что просто явная защита).
  if (VIEW_ONLY_ROLES.includes(role)) return 'view';

  return ROLE_BASE_MODE[role] ?? 'view';
}

// ── Производные хелперы ──
export const canMoveStage = (mode: ProjectAccessMode) => mode === 'full';
export const canEditFields = (mode: ProjectAccessMode) => mode === 'full';
export const canManageDeadlines = (mode: ProjectAccessMode) => mode === 'full';
export const canCloseProject = (mode: ProjectAccessMode) => mode === 'full';
export const canComment = (mode: ProjectAccessMode) => mode !== 'view';
export const canAttachFiles = (mode: ProjectAccessMode) => mode !== 'view';
export const canCompleteTasks = (mode: ProjectAccessMode) => mode !== 'view';

export const ACCESS_MODE_LABELS: Record<ProjectAccessMode, string> = {
  full: 'Полный доступ',
  contribute: 'Участие без редактирования',
  view: 'Только просмотр',
};
