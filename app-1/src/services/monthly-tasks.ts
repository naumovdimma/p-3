// Задачи ежемесячных услуг (ТО) — единый источник для карточки договора
// и для общего раздела «Задачи» (/tasks).

import type { MonthlyProject } from '@/types/monthly-project';
import type { ProjectTask } from '@/types/project-tasks';
import { getTaskStatusOverrides } from '@/services/task-status-overrides';
import { CP_OUTCOME_LABELS } from '@/types/project';
import { monthlyApi } from '@/services/monthly-projects';
import { toast } from 'sonner';
import { taskPatternsApi, applyBuiltinPatternSettings, toMonthlyPatternStage } from '@/services/task-patterns';

export interface StageTaskUpload {
  /** Тип документа (он же категория файла) — определяет слот в карточке */
  docType: string;
  /** Цикл, к которому привязан файл (для этапа «Ежемесячные (цикл)») */
  cycleId?: string;
  accept?: string;
}

export interface StageTask {
  id: string;
  title: string;
  done: boolean;
  assignee: string;
  hint?: string;
  toggleable?: boolean;
  onToggle?: () => void;
  /** Задача закрывается загрузкой файла в слот карточки договора ТО */
  upload?: StageTaskUpload;
}

/** Роли-исполнители (из регламента отделов) */
export const ROLE = {
  manager: 'Менеджер',
  adminHead: 'Нач. админ. отдела',
  techHead: 'Нач. тех. отдела',
  engineer: 'Инженер',
  accountant: 'Пом. бухгалтера',
  system: 'Система',
} as const;

export interface ManualCtl {
  isDone: (key: string) => boolean;
  toggle: (key: string) => void;
  canEdit: boolean;
}

function buildBuiltinStageTasks(p: MonthlyProject, canManage: boolean, m: ManualCtl): StageTask[] {
  const lastCycle = p.cycles[p.cycles.length - 1];
  /** Ручная задача-чеклист (нет автоматического источника истины) */
  const manual = (id: string, title: string, assignee: string, hint?: string): StageTask => ({
    id,
    title,
    assignee,
    hint,
    done: m.isDone(id),
    toggleable: m.canEdit,
    onToggle: () => m.toggle(id),
  });

  /** Задача-вложение: закрывается загрузкой файла в слот карточки. */
  const attach = (
    id: string,
    title: string,
    assignee: string,
    docType: string,
    opts: { cycleId?: string; hint?: string; accept?: string } = {},
  ): StageTask => ({
    id,
    title,
    assignee,
    hint: opts.hint,
    done: p.documents.some(
      (d) => d.type === docType && (opts.cycleId ? d.cycle_id === opts.cycleId : !d.cycle_id),
    ),
    upload: { docType, cycleId: opts.cycleId, accept: opts.accept },
  });

  switch (p.status) {


    case 'cp':
      return [
        {
          id: 'cp-build',
          title: 'Подготовить КП на ежемесячные услуги',
          done: !!p.cp?.generated_at || p.documents.some((d) => d.type === 'cp'),
          assignee: ROLE.manager,
        },
        manual('cp-path', 'Определить путь: прямой договор / аукцион', ROLE.manager),
        {
          id: 'cp-approve',
          title: 'Согласовать КП с заказчиком',
          done: p.cp?.outcome === 'approved',
          assignee: ROLE.manager,
          hint: p.cp?.outcome && p.cp.outcome !== 'approved'
            ? `Текущий итог: ${CP_OUTCOME_LABELS[p.cp.outcome]}`
            : 'Зафиксируйте итог согласования ниже',
        },

      ];
    case 'contract_draft':
      return [
        manual('ct-draft', 'Подготовить проект договора по согласованному КП', ROLE.manager),
        {
          id: 'ct-requisites',
          title: 'Заполнить реквизиты заказчика (ИНН, БИК, счёт)',
          done: !!p.client_inn && !!p.client_bik && !!p.client_account,
          assignee: ROLE.manager,
        },
        manual('ct-agree', 'Согласование договора / подготовка аукциона', ROLE.adminHead),
        manual('ct-auction', 'Аукцион: подача, игра, проверка контракта', ROLE.adminHead,
          'Только для аукционного пути'),
      ];
    case 'draft':
      return [
        attach('sign-upload', 'Загрузить подписанный договор', ROLE.manager, 'contract', {
          hint: 'PDF/скан подписанного договора — прикрепите файл',
          accept: 'application/pdf,image/*,.doc,.docx',
        }),
        manual('sign-contract', 'Подтвердить подписание договора (ЭДО или бумага)', ROLE.adminHead,
          'Отметьте после получения подписей обеих сторон'),
        {
          id: 'sign-dates',
          title: 'Зафиксировать срок действия договора',
          done: !!p.contract_start_date && !!p.contract_end_date,
          assignee: ROLE.manager,
        },
      ];
    case 'work_start':
      return [
        {
          id: 'ws-engineer',
          title: 'Назначить ответственного инженера',
          done: !!p.engineer_id,
          assignee: ROLE.techHead,
          hint: p.engineer_name ? `Назначен: ${p.engineer_name}` : 'Выберите инженера ниже',
        },
        manual('setup-ip', 'Внести IP в базу и подключить канал связи', ROLE.techHead,
          p.no_channels_provided ? 'Каналы не предоставляем' : undefined),
        manual('setup-to-base', 'Если ТО входит — внести объект в базу «Тех. обслуживание»', ROLE.techHead),
        manual('setup-docs', 'Подготовить пакет документов по договору, распечатать журналы', ROLE.manager),
        manual('setup-assign', 'Распределить адреса по объектам', ROLE.adminHead),
        {
          id: 'setup-addresses',
          title: 'Добавить адреса объектов',
          done: p.addresses.length > 0,
          assignee: ROLE.manager,
        },
        manual('fm-journals', 'Забрать журналы, подписанные контракты и закрывающие в офисе', ROLE.engineer),
        manual('fm-call', 'Позвонить безопаснику, познакомиться, согласовать дату выезда', ROLE.engineer),
        {
          id: 'primary-survey',
          title: 'Выезд на объект: ТО, журнал, испытания (фото/видео)',
          done: !!p.primary_survey?.filled_at,
          assignee: ROLE.engineer,
          hint: p.is_channel_only ? 'Только каналы — выезд не требуется' : undefined,
        },
        attach('ws-survey-file', 'Прикрепить анкету выезда (файл таблицы)', ROLE.engineer, 'survey_form', {
          hint: 'XLS / XLSX / CSV — заполненная анкета после выезда',
          accept: '.xls,.xlsx,.csv,application/pdf',
        }),
        attach('ws-photo', 'Фотофиксация оборудования при первичном осмотре', ROLE.engineer, 'ws_photo', {
          hint: 'Фото шкафов, приборов, колодцев',
          accept: 'image/*,application/pdf',
        }),
        attach('ws-journal', 'Завести журнал ТО и подписать у заказчика', ROLE.engineer, 'ws_journal', {
          hint: 'Скан или фото первой страницы журнала',
          accept: 'image/*,application/pdf',
        }),
        attach('ws-scheme', 'Схема подключения и перечень IP-адресов объекта', ROLE.techHead, 'ws_scheme', {
          hint: 'Схема / таблица адресов после настройки каналов',
        }),
        attach('ws-protocol', 'Протоколы испытаний и пусконаладки', ROLE.engineer, 'ws_protocol', {
          hint: 'Файлы измерительных приборов, протоколы',
        }),
        {
          id: 'first-cycle',
          title: 'Открыть первый расчётный цикл',
          done: !!lastCycle?.is_first,
          assignee: ROLE.system,
          hint: 'Создаётся автоматически по дню закрытия',
        },
        manual('fm-closing', 'Подготовить закрывающие документы', ROLE.manager),
        {
          id: 'first-docs',
          title: 'Выставить счёт и акт за первый месяц',
          done: !!lastCycle?.docs_generated,
          assignee: ROLE.accountant,
          toggleable: canManage && !!lastCycle && !lastCycle.docs_generated,
          onToggle: () => {
            if (!lastCycle) return;
            monthlyApi.generateDocs(p.id, lastCycle.id);
            toast.success('Акт и счёт сгенерированы');
          },
        },
        {
          id: 'first-paid',
          title: 'Оплата первого месяца',
          done: !!lastCycle?.paid,
          assignee: ROLE.accountant,
          toggleable: canManage && !!lastCycle && !lastCycle.paid,
          onToggle: () => {
            if (!lastCycle) return;
            monthlyApi.markPaid(p.id, lastCycle.id);
            toast.success('Отмечена оплата');
          },
        },
      ];
    case 'recurring': {
      const cy = lastCycle ? `${String(lastCycle.period_month).padStart(2, '0')}.${lastCycle.period_year}` : '';
      return [
        {
          id: 'cycle-open',
          title: lastCycle ? `Цикл ${cy} открыт` : 'Цикл будет открыт по дню закрытия',
          done: !!lastCycle,
          assignee: ROLE.system,
        },
        manual(`rc-pickup-${cy}`, 'Забрать документы перед выездом (при ЭДО — электронно)', ROLE.engineer),
        attach('cycle-visit', `Подтвердить выезд на объект (${cy})`, ROLE.engineer, 'visit_confirm', {
          cycleId: lastCycle?.id,
          hint: 'Фото с объекта / отметка о прибытии',
          accept: 'image/*,application/pdf',
        }),
        attach('cycle-to-confirm', `Подтвердить проведение ТО (${cy})`, ROLE.engineer, 'to_confirm', {
          cycleId: lastCycle?.id,
          hint: 'Журнал ТО с подписью заказчика, протоколы измерений',
          accept: 'image/*,application/pdf,.xls,.xlsx',
        }),
        {
          id: 'survey',
          title: 'Выезд: ТО, заполнение журнала, испытания (фото журнала, видео)',
          done: !!lastCycle?.survey?.submitted_at,
          assignee: ROLE.engineer,
          hint: p.is_channel_only ? 'Только каналы — ТО не требуется' : undefined,
        },
        manual(`rc-closing-${cy}`, 'Подготовить закрывающие документы', ROLE.manager),
        {
          id: 'docs',
          title: 'Выставить счёт (последний день месяца или дата по договору)',
          done: !!lastCycle?.docs_generated,
          assignee: ROLE.accountant,
          toggleable: canManage && !!lastCycle && !lastCycle.docs_generated,
          onToggle: () => {
            if (!lastCycle) return;
            monthlyApi.generateDocs(p.id, lastCycle.id);
            toast.success('Акт и счёт сгенерированы');
          },
        },
        {
          id: 'paid',
          title: 'Отметить оплату',
          done: !!lastCycle?.paid,
          assignee: ROLE.accountant,
          toggleable: canManage && !!lastCycle && !lastCycle.paid,
          onToggle: () => {
            if (!lastCycle) return;
            monthlyApi.markPaid(p.id, lastCycle.id);
            toast.success('Отмечена оплата');
          },
        },
      ];
    }
    case 'payment': {
      const cy = lastCycle ? `${String(lastCycle.period_month).padStart(2, '0')}.${lastCycle.period_year}` : '';
      const tasks: StageTask[] = [
        {
          id: 'invoice',
          title: 'Счёт и закрывающие направлены заказчику',
          done: !!lastCycle?.docs_generated,
          assignee: ROLE.accountant,
        },
        manual(`pm-check-${cy}`, 'Контроль получения счёта и закрывающих, проверка правильности', ROLE.manager),
        {
          id: 'paid',
          title: 'Оплата поступила',
          done: !!lastCycle?.paid,
          assignee: ROLE.accountant,
          toggleable: canManage && !!lastCycle && !lastCycle.paid,
          onToggle: () => {
            if (!lastCycle) return;
            monthlyApi.markPaid(p.id, lastCycle.id);
            toast.success('Отмечена оплата');
          },
        },
      ];
      if (p.payment_status === 'overdue') {
        tasks.push({
          id: 'warning-letter',
          title: 'Просрочка: письмо с предупреждением об отключении',
          done: p.documents.some((d) => d.type === 'warning_letter'),
          assignee: ROLE.manager,
          hint: 'Через 2 недели просрочки или по условиям договора',
        });
      }
      return tasks;
    }
    case 'completed':
    case 'archived':
      return [{ id: 'completed', title: 'Проект завершён', done: true, assignee: ROLE.system }];
    default:
      return [];
  }
}

/**
 * Задачи этапа договора ТО: зашитые в коде задачи с применёнными настройками
 * из Справочника → «Паттерны задач ТО» + пользовательские паттерны этапа.
 */
export function buildStageTasks(p: MonthlyProject, canManage: boolean, m: ManualCtl): StageTask[] {
  const stage = toMonthlyPatternStage(p.status);
  const builtin = applyBuiltinPatternSettings(buildBuiltinStageTasks(p, canManage, m), stage);

  const custom = taskPatternsApi.getCustomByStage(stage).map<StageTask>((pt) => {
    const id = `pattern-${pt.id}`;
    return {
      id,
      title: pt.title,
      assignee: pt.assignee_role,
      hint: pt.description || (pt.days_offset != null ? `Дедлайн: +${pt.days_offset} дн.` : undefined),
      done: m.isDone(id),
      toggleable: m.canEdit,
      onToggle: () => m.toggle(id),
    };
  });

  return [...builtin, ...custom];
}

/** Префикс ключей ручных отметок задач ТО в общей таблице оверрайдов. */
export const monthlyTaskKey = (projectId: string, taskId: string) =>
  `monthly:${projectId}:${taskId}`;

/** Read-only контроллер ручных отметок (для генерации задач вне карточки). */
function readOnlyCtl(projectId: string, overrides: Record<string, string | undefined>): ManualCtl {
  return {
    canEdit: false,
    isDone: (key: string) => overrides[monthlyTaskKey(projectId, key)] === 'done',
    toggle: () => { /* no-op */ },
  };
}

/** Роль-исполнитель → подпись, совпадающая с ролями обычных задач. */
const STAGE_LABEL: Record<string, string> = {
  cp: 'Формирование КП',
  contract_draft: 'Формирование договора',
  draft: 'Подписание договора',
  work_start: 'Начало работ',
  recurring: 'Ежемесячное обслуживание',
  payment: 'Оплата',
  completed: 'Завершено',
  archived: 'Архив',
};

/**
 * Превращает задачи этапов всех договоров ТО в обычные ProjectTask,
 * чтобы они попадали в общий раздел «Задачи».
 */
export function generateMonthlyProjectTasks(projects: MonthlyProject[]): ProjectTask[] {
  const overrides = getTaskStatusOverrides();
  const out: ProjectTask[] = [];

  for (const p of projects) {
    if (p.lifecycle_state === 'terminated') continue;
    if (p.status === 'archived') continue;

    const stageTasks = buildStageTasks(p, true, readOnlyCtl(p.id, overrides));
    for (const t of stageTasks) {
      if (t.assignee === ROLE.system) continue;
      out.push({
        id: `monthly-${p.id}-${t.id}`,
        project_id: `monthly:${p.id}`,
        project_title: `ТО · ${p.title}`,
        title: t.title,
        description: t.hint,
        assignee_role: t.assignee,
        status: t.done ? 'done' : 'todo',
        blocking: false,
        stage: 'maintenance',
        created_at: p.updated_at || p.created_at,
        completion_type: t.toggleable ? 'manual' : 'auto',
        source: 'auto',
        priority: p.payment_status === 'overdue' ? 'high' : 'medium',
        subtasks: [],
        requires_attachment: !!t.upload,
        attachment_label: t.upload ? 'Файлы по задаче' : undefined,
        attachment_hint: t.upload ? (t.hint ?? 'Загрузите файл — он попадёт в карточку договора') : undefined,
        monthly_project_id: t.upload ? p.id : undefined,
        monthly_cycle_id: t.upload?.cycleId,
        monthly_doc_type: t.upload?.docType,
      });
    }
  }
  return out;
}
