import { endOfDay, parseISO } from 'date-fns';
import type { BackendTask } from '@/services/api-records';
import type { ProjectTask } from '@/types/project-tasks';

/** A calendar deadline is inclusive in the user's local time zone. */
export function taskDeadline(value: string) {
  const parsed = parseISO(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? endOfDay(parsed) : parsed;
}

export function toProjectTask(record: BackendTask, projectTitle: string): ProjectTask {
  const lines = (record.description || '').split('\n');
  const prefix = 'Исполнитель: ';
  const assignee = lines[0].startsWith(prefix) ? lines.shift()?.slice(prefix.length).trim() : undefined;
  return {
    id: `manual-${record.id}`,
    _backendId: String(record.id),
    project_id: String(record.project_id),
    project_title: projectTitle,
    title: record.title,
    description: lines.join('\n').trim() || undefined,
    assignee_name: assignee,
    assignee_employee_id: Number(record.assignee_employee_id) || undefined,
    assignee_role: record.assignee_role,
    status: record.status || 'todo',
    blocking: false,
    stage: record.stage as ProjectTask['stage'],
    created_at: record.created_at,
    completion_type: 'manual',
    source: 'manual',
    // The board uses three priority levels. The contract still retains 'critical'.
    priority: record.priority === 'critical' || record.priority === 'high'
      ? 'high' : record.priority === 'low' ? 'low' : 'medium',
    subtasks: [],
    created_by: record.created_by,
    deadline: record.deadline ?? undefined,
  };
}
