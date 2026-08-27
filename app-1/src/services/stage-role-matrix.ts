// Фиксированная матрица ролей по этапам проекта
// Зашитые роли: Исполнитель / Помощник / Наблюдатель — на каждом этапе свой набор.
// Источник истины — таблица из ТЗ (см. изображение в чате).

import type { KanbanColumn } from '@/types/project';

export type StageRoleSlot = 'doer' | 'helper' | 'watcher';

export const STAGE_ROLE_SLOT_LABELS: Record<StageRoleSlot, string> = {
  doer: 'Исполнитель',
  helper: 'Помощник',
  watcher: 'Наблюдатель',
};

// Используем удобочитаемые названия должностей (так же, как в карточке Команда / задачах)
export interface StageRoleMatrixEntry {
  doer: string[];     // основной исполнитель (обычно один)
  helper: string[];   // помощники
  watcher: string[];  // наблюдатели
}

// Маппинг этапа → зашитые роли
// `cancelled` опускаем — там работа не ведётся.
export const STAGE_ROLE_MATRIX: Partial<Record<KanbanColumn, StageRoleMatrixEntry>> = {
  incoming: {
    doer: ['Менеджер'],
    helper: ['Гл. менеджер'],
    watcher: ['Агент'],
  },
  sales_quiz: {
    doer: ['Менеджер'],
    helper: ['Гл. менеджер'],
    watcher: ['Агент'],
  },
  cp_approval: {
    doer: ['Гл. менеджер'],
    helper: ['Менеджер'],
    watcher: ['Зам. директора'],
  },
  supply: {
    doer: ['Менеджер'],
    helper: ['Гл. менеджер'],
    watcher: ['Зам. директора'],
  },
  installation: {
    doer: ['Менеджер'],
    helper: ['Гл. менеджер'],
    watcher: ['Зам. директора'],
  },
  mounting: {
    doer: ['Инженер'],
    helper: ['Гл. менеджер'],
    watcher: ['Тех. директор'],
  },
  commissioning: {
    doer: ['Гл. менеджер'],
    helper: ['Менеджер'],
    watcher: ['Тех. директор'],
  },
  handover_112: {
    doer: ['Гл. менеджер'],
    helper: ['Менеджер'],
    watcher: ['Тех. директор'],
  },
  documents: {
    doer: ['Менеджер'],
    helper: ['Гл. менеджер', 'Тех. директор', 'Пом. бухгалтера'],
    watcher: ['Зам. директора'],
  },
  maintenance: {
    doer: ['Пом. бухгалтера'],
    helper: ['Гл. бухгалтер'],
    watcher: ['Зам. директора'],
  },
  completed: {
    doer: ['Менеджер'],
    helper: ['Гл. менеджер', 'Инженер'],
    watcher: ['Зам. директора'],
  },
};


export function getStageRoleMatrix(stage: KanbanColumn): StageRoleMatrixEntry | null {
  return STAGE_ROLE_MATRIX[stage] ?? null;
}
