import type { Lead, LeadStatus, LeadWorkDirection } from '@/types/lead';
import type { KanbanColumn, ProjectSiteSystemKey } from '@/types/project';
import { COLUMN_LABELS } from '@/types/kanban-guards';

/**
 * Что переходит из лида в проект при конвертации.
 *
 * В лиде хранится только квалификация (направления, контакты, статус), а КП
 * собирается уже в проекте. Эти правила повторяют серверные: интерфейс
 * показывает менеджеру фактический результат, а не отдельное обещание.
 */

/** Направление работ лида → инженерные системы площадки проекта. */
export const LEAD_DIRECTION_SYSTEMS: Record<LeadWorkDirection, ProjectSiteSystemKey[]> = {
  oso_rso: ['apu'],
  sps: ['fire'],
  soue: ['soue'],
  rspi: ['rspi'],
  channels: ['channels'],
  maintenance: [],
  other: [],
};

/** Направления-услуги: системой не становятся, оформляются в проекте отдельно. */
export const LEAD_SERVICE_DIRECTIONS: LeadWorkDirection[] = ['maintenance', 'other'];

/** Статус лида → этап проекта, на который он встаёт после конвертации. */
export const LEAD_STATUS_PROJECT_COLUMN: Record<LeadStatus, KanbanColumn> = {
  new: 'incoming',
  called: 'incoming',
  survey_scheduled: 'sales_quiz',
  survey_done: 'sales_quiz',
  cp_issued: 'cp_approval',
  converted: 'incoming',
  rejected: 'incoming',
};

const KNOWN_DIRECTIONS = new Set<string>(Object.keys(LEAD_DIRECTION_SYSTEMS));
const KNOWN_STATUSES = new Set<string>(Object.keys(LEAD_STATUS_PROJECT_COLUMN));

function isLeadWorkDirection(value: unknown): value is LeadWorkDirection {
  return typeof value === 'string' && KNOWN_DIRECTIONS.has(value);
}

/** Направления лида с поддержкой старой записи в одном поле. */
export function leadWorkDirections(
  lead: Pick<Lead, 'work_directions' | 'work_direction'>,
): LeadWorkDirection[] {
  const list = Array.isArray(lead.work_directions) ? lead.work_directions.filter(isLeadWorkDirection) : [];
  const unique = Array.from(new Set(list));
  if (unique.length === 0 && isLeadWorkDirection(lead.work_direction)) {
    return [lead.work_direction];
  }
  return unique;
}

export interface LeadConversionPlan {
  directions: LeadWorkDirection[];
  /** Системы, которые появятся у площадки нового проекта. */
  systems: ProjectSiteSystemKey[];
  /** Направления, которые остаются услугой и не превращаются в систему. */
  serviceDirections: LeadWorkDirection[];
  column: KanbanColumn;
  columnLabel: string;
  needsSurvey: boolean;
}

export function leadConversionPlan(
  lead: Pick<Lead, 'work_directions' | 'work_direction' | 'status' | 'needs_survey'>,
): LeadConversionPlan {
  const directions = leadWorkDirections(lead);
  const systems: ProjectSiteSystemKey[] = [];
  for (const direction of directions) {
    for (const system of LEAD_DIRECTION_SYSTEMS[direction]) {
      if (!systems.includes(system)) systems.push(system);
    }
  }

  const status = String(lead.status || '');
  const column: KanbanColumn = KNOWN_STATUSES.has(status)
    ? LEAD_STATUS_PROJECT_COLUMN[status as LeadStatus]
    : 'incoming';

  return {
    directions,
    systems,
    serviceDirections: directions.filter(direction => LEAD_SERVICE_DIRECTIONS.includes(direction)),
    column,
    columnLabel: COLUMN_LABELS[column],
    needsSurvey: Boolean(lead.needs_survey),
  };
}
