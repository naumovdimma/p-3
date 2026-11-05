// Производные данные по паспорту объекта: связанные сущности, системы,
// срок контракта и последнее действие. Используется списком объектов и шитом.

import type { ObjectPassport } from '@/types/object-passport';
import type { Project } from '@/types/project';
import type { Lead } from '@/types/lead';
import type { MonthlyProject } from '@/types/monthly-project';
import { COLUMN_LABELS } from '@/types/kanban-guards';
import { MONTHLY_COLUMNS } from '@/types/monthly-project';
import { STATUS_LABELS as LEAD_STATUS_LABELS } from '@/types/lead';
import { filesApi } from '@/services/api';
import { tasksApi, commentsApi } from '@/services/api-extended';
import { SYSTEM_CATALOG, normalizeSystemKeys } from '@/lib/system-catalog';

/** Нормализация адреса для сопоставления сущностей без прямой связи. */
export function normAddr(value?: string): string {
  return (value || '').toLowerCase().replace(/[«»"'.,]/g, '').replace(/\s+/g, ' ').trim();
}

const SHORT_SYSTEM_LABELS: Record<string, string> = Object.fromEntries(
  SYSTEM_CATALOG.map((entry) => [entry.key, entry.short]),
);

const MONTHLY_SERVICE_LABELS: Record<string, string> = {
  apu: 'АПУ',
  rspi: 'РСПИ / 112',
  fire: 'АПС (ТО)',
  channels: 'Каналы связи',
};

/** Нормализация legacy-статусов ТО к меткам колонок. */
export function monthlyStageLabel(status: string): string {
  const alias: Record<string, string> = {
    setup: 'work_start',
    first_month: 'recurring',
    archived: 'completed',
  };
  const key = alias[status] ?? status;
  return MONTHLY_COLUMNS.find(c => c.key === key)?.title ?? status;
}

export function linkedProjectsFor(object: ObjectPassport, projects: Project[]): Project[] {
  const target = normAddr(object.address);
  return projects.filter(p =>
    (p.object_id && String(p.object_id) === object.id) ||
    (p.sites ?? []).some(st => st.object_id && String(st.object_id) === object.id) ||
    (!!target && (
      normAddr(p.address) === target ||
      (p.sites ?? []).some(st => normAddr(st.address) === target)
    )));
}

export function linkedMonthlyFor(object: ObjectPassport, monthly: MonthlyProject[]): MonthlyProject[] {
  const target = normAddr(object.address);
  return monthly.filter(m =>
    (m.object_id && String(m.object_id) === object.id) ||
    (m.addresses ?? []).some(a => a.object_id && String(a.object_id) === object.id) ||
    (m.sites ?? []).some(st => st.object_id && String(st.object_id) === object.id) ||
    (!!target && (m.addresses ?? []).some(a => normAddr(a.address) === target)));
}

/**
 * Лиды по объекту: прямая связь, связь через проект (в обе стороны — lead.project_id
 * и project.lead_id), совпадение номера заявки либо адреса.
 */
export function linkedLeadsFor(
  object: ObjectPassport,
  leads: Lead[],
  projects: Project[],
): Lead[] {
  const target = normAddr(object.address);
  const projectIds = new Set(projects.map(p => String(p.id)));
  const leadIds = new Set(
    projects
      .map(p => (p as Project & { lead_id?: string | number }).lead_id)
      .filter(v => v !== undefined && v !== null)
      .map(v => String(v)),
  );
  const requestNumbers = new Set(
    projects.map(p => (p.request_number || '').trim().toLowerCase()).filter(Boolean),
  );

  return leads.filter((l) => {
    if (l.object_id && String(l.object_id) === object.id) return true;
    if (leadIds.has(String(l.id))) return true;
    if (l.project_id && projectIds.has(String(l.project_id))) return true;
    if (l.request_number && requestNumbers.has(l.request_number.trim().toLowerCase())) return true;
    if (!!target && normAddr(l.client_address) === target) return true;
    // Объект часто создаётся из карточки лида: сопоставляем по ИНН либо по заказчику
    const inn = (object.client_inn || '').trim();
    if (inn && (l.client_inn || '').trim() === inn) return true;
    const client = (object.client_name || '').trim().toLowerCase();
    return !!client && (l.client_name || '').trim().toLowerCase() === client;
  });
}

/** Системы на объекте: из адресов проектов, услуг ТО и оборудования паспорта. */
export function objectSystems(
  object: ObjectPassport,
  projects: Project[],
  monthly: MonthlyProject[],
): string[] {
  const out = new Set<string>();
  const target = normAddr(object.address);

  projects.forEach((p) => {
    const sites = (p.sites ?? []).filter(st =>
      (st.object_id && String(st.object_id) === object.id) ||
      (!!target && normAddr(st.address) === target) ||
      (p.sites ?? []).length === 1);
    sites.forEach(st => normalizeSystemKeys(st.systems).forEach((k) => {
      const label = SHORT_SYSTEM_LABELS[k];
      if (label) out.add(label);
    }));
  });

  monthly.forEach((m) => {
    Object.entries(m.services ?? {}).forEach(([k, on]) => {
      if (on && MONTHLY_SERVICE_LABELS[k]) out.add(MONTHLY_SERVICE_LABELS[k]);
    });
  });

  if (object.system_112_status !== 'not_started') out.add('РСПИ / 112');

  return Array.from(out);
}

/** Ближайшая дата окончания контракта (ТО) по объекту. */
export function objectContractEnd(monthly: MonthlyProject[]): string | undefined {
  const dates = monthly
    .map(m => m.contract_end_date)
    .filter((d): d is string => !!d)
    .sort();
  return dates[dates.length - 1];
}

export interface ObjectLastAction {
  date?: string;
  text: string;
}

/**
 * Активность по связанным проектам: загруженные файлы, комментарии и
 * выполненные задачи. Возвращает события, сгруппированные по project_id.
 */
export async function fetchProjectActivity(
  projectIds: string[],
): Promise<Record<string, ObjectLastAction[]>> {
  const out: Record<string, ObjectLastAction[]> = {};
  if (projectIds.length === 0) return out;

  const ids = projectIds.slice(0, 40);
  const [tasks, ...perProject] = await Promise.all([
    tasksApi.getAll({ status: 'done' }).catch(() => [] as any[]),
    ...ids.map(async (id) => {
      const [files, comments] = await Promise.all([
        filesApi.getByProject(id).catch(() => [] as any[]),
        commentsApi.getByProject(id).catch(() => [] as any[]),
      ]);
      return { id, files, comments };
    }),
  ]);

  const push = (pid: string, date: string | undefined, text: string) => {
    if (!date) return;
    (out[pid] ||= []).push({ date, text });
  };

  perProject.forEach(({ id, files, comments }) => {
    files.forEach((f: any) => push(
      id,
      f.updated_at || f.created_at,
      `Загружен файл «${f.original_name || f.name || 'без имени'}»`,
    ));
    comments.forEach((c: any) => push(
      id,
      c.updated_at || c.created_at,
      `Комментарий${c.author_name ? ` — ${c.author_name}` : ''}: ${String(c.text || '').slice(0, 80)}`,
    ));
  });

  const idSet = new Set(ids);
  (tasks || []).forEach((t: any) => {
    const pid = String(t.project_id ?? '');
    if (!idSet.has(pid)) return;
    push(pid, t.updated_at || t.created_at, `Задача выполнена: ${t.title || ''}`.trim());
  });

  return out;
}

/** Последнее событие по объекту или связанной сущности. */
export function objectLastAction(
  object: ObjectPassport,
  projects: Project[],
  monthly: MonthlyProject[],
  leads: Lead[],
  activityByProject: Record<string, ObjectLastAction[]> = {},
): ObjectLastAction | undefined {
  const events: ObjectLastAction[] = [];

  const push = (date: string | undefined, text: string) => {
    if (!date) return;
    events.push({ date, text });
  };

  push(object.updated_at ?? object.created_at, 'Паспорт объекта обновлён');

  leads.forEach(l => push(
    l.updated_at || l.created_at,
    `Лид ${l.request_number || ''}: ${LEAD_STATUS_LABELS[l.status] ?? l.status}`.trim(),
  ));
  projects.forEach((p) => {
    push(
      p.updated_at || p.created_at,
      `Проект ${p.request_number || ''}: ${COLUMN_LABELS[p.column] ?? p.column}`.trim(),
    );
    (activityByProject[String(p.id)] ?? []).forEach(ev => push(
      ev.date,
      `${p.request_number ? `${p.request_number} · ` : ''}${ev.text}`,
    ));
  });
  monthly.forEach(m => push(
    m.updated_at || m.created_at,
    `ТО ${m.request_number || ''}: ${monthlyStageLabel(m.status)}`.trim(),
  ));

  events.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
  return events[0];
}
