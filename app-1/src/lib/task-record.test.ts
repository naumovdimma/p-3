import { expect, it } from 'vitest';
import { taskDeadline, toProjectTask } from './task-record';

it('keeps a task due today active through the entire local day', () => {
  expect(taskDeadline('2027-01-02')).toEqual(new Date(2027, 0, 2, 23, 59, 59, 999));
  expect(taskDeadline('2027-01-02T09:30:00Z').toISOString()).toBe('2027-01-02T09:30:00.000Z');
});

it('keeps the employee, description and deadline on critical tasks in the three-level board', () => {
  expect(toProjectTask({
    id: 8, project_id: 9000002, title: 'Проверить договор', stage: 'recurring',
    assignee_role: 'Инженер', assignee_employee_id: 12, description: 'Исполнитель: Иванов\nПроверить п. 4',
    priority: 'critical', status: 'todo', is_manual: true, deadline: '2027-02-01', created_at: '2026-12-01',
  }, 'ТО')).toMatchObject({
    _backendId: '8', assignee_name: 'Иванов', assignee_employee_id: 12,
    description: 'Проверить п. 4', priority: 'high', deadline: '2027-02-01',
  });
});
