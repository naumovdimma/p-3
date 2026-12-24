import { Project, KanbanColumn, PNR_CHECKLIST_DEFAULT } from '@/types/project';
import { getColumnIndex } from '@/types/kanban-guards';
import { taskPatternsApi, applyBuiltinPatternSettings } from '@/services/task-patterns';

export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type TaskCompletionType = 'auto' | 'manual';
export type TaskSource = 'auto' | 'manual';
export type TaskPriority = 'high' | 'medium' | 'low';

export interface ProjectSubTask {
  id: string;
  title: string;
  done: boolean;
}

export interface TaskAttachment {
  id: string;
  name: string;
  size: number;
  uploaded_at: string;
  url?: string;
}

export interface ProjectTask {
  /** Persisted task identifier, separate from the generated UI key. */
  _backendId?: string;
  id: string;
  project_id: string;
  project_title: string;
  title: string;
  description?: string;
  assignee_role: string;
  /** Конкретный сотрудник-исполнитель (если выбран при постановке) */
  assignee_name?: string;
  assignee_employee_id?: number;
  status: TaskStatus;
  blocking: boolean;
  stage: KanbanColumn;
  created_at: string;
  completion_type: TaskCompletionType;
  source: TaskSource;
  priority: TaskPriority;
  scheduledDate?: string;
  subtasks: ProjectSubTask[];
  created_by?: string;
  /** If true, the task requires file attachments from the assignee */
  requires_attachment?: boolean;
  /** Label describing what documents are needed */
  attachment_label?: string;
  /** Detailed hint explaining which documents to upload */
  attachment_hint?: string;
  /** Attached files (stored in localStorage for now) */
  attachments?: TaskAttachment[];
  /** Deadline for the task */
  deadline?: string;
  /** Договор ТО: файлы задачи попадают в слот карточки «Ежемесячные услуги» */
  monthly_project_id?: string;
  monthly_cycle_id?: string;
  monthly_doc_type?: string;
}

const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  todo: 'К выполнению',
  in_progress: 'В работе',
  done: 'Выполнено',
};

export { TASK_STATUS_LABEL };

// Helper to infer priority from project
function inferPriority(project: Project): TaskPriority {
  if (project.priority === 'critical' || project.priority === 'high') return 'high';
  if (project.priority === 'medium') return 'medium';
  return 'low';
}

/** Задачи, зашитые в коде (их настройки редактируются в Справочнике) */
function buildBuiltinStageTasks(project: Project): ProjectTask[] {


  const tasks: ProjectTask[] = [];
  const now = new Date().toISOString();
  const prio = inferPriority(project);
  const base = { project_id: project.id, project_title: project.title, created_at: now, source: 'auto' as TaskSource, priority: prio, subtasks: [] as ProjectSubTask[] };

  if (project.column === 'incoming') {
    tasks.push({
      ...base, id: 'at1', title: 'Назначить ответственного менеджера', assignee_role: 'Гл. менеджер',
      status: project.assignees.head_manager ? 'done' : 'todo', blocking: false, stage: 'incoming', completion_type: 'auto',
    });
  }

  if (project.column === 'sales_quiz') {
    tasks.push({
      ...base, id: 'at2', title: 'Заполнить анкету-опросник', assignee_role: 'Менеджер',
      status: project.sales.questionnaire_filled ? 'done' : 'todo', blocking: false, stage: 'sales_quiz', completion_type: 'auto',
    });
    tasks.push({
      ...base, id: 'at2b', title: 'Загрузить фото с объекта', assignee_role: 'Инженер',
      status: 'todo', blocking: false, stage: 'sales_quiz', completion_type: 'manual',
      requires_attachment: true, attachment_label: 'Фотографии объекта',
      attachment_hint: 'Загрузите фотографии объекта: общий вид здания, входные группы, помещения где будет производиться монтаж, существующее оборудование, электрощитовые, кабельные трассы.',
      subtasks: [
        { id: 'st-survey-1', title: 'Связаться с заказчиком', done: false },
        { id: 'st-survey-2', title: 'Назначить дату обследования', done: false },
        { id: 'st-survey-3', title: 'Провести обследование объекта', done: false },
        { id: 'st-survey-4', title: 'Приложить фотографии объекта', done: false },
      ],
      scheduledDate: project.sales.survey_date,
    });
    tasks.push({
      ...base, id: 'at2c', title: 'Выбрать тип договора', assignee_role: 'Менеджер',
      status: project.sales.contract_status !== 'none' ? 'done' : 'todo', blocking: false, stage: 'sales_quiz', completion_type: 'auto',
    });
    if (project.sales.questionnaire_data?.needs_survey) {
      tasks.push({
        ...base, id: 'at2d', title: 'Запросить монтажника', assignee_role: 'Менеджер',
        status: project.sales.installer_requested ? 'done' : 'todo', blocking: false, stage: 'sales_quiz', completion_type: 'auto',
      });
      tasks.push({
        ...base, id: 'at2e', title: 'Назначение монтажника техдиром', assignee_role: 'Тех. директор',
        status: project.sales.installer_assigned_id ? 'done' : 'todo', blocking: false, stage: 'sales_quiz', completion_type: 'auto',
      });
      if (project.sales.installer_crew_document_ready) {
        tasks.push({
          ...base, id: 'at2f', title: 'Отправить список сотрудников клиенту', assignee_role: 'Менеджер',
          status: project.sales.installer_crew_document_sent ? 'done' : 'todo', blocking: false, stage: 'sales_quiz', completion_type: 'auto',
        });
      }
    }
  }

  if (project.column === 'cp_approval') {
    tasks.push({
      ...base, id: 'at3', title: 'Заполнить конструктор КП', assignee_role: 'Менеджер',
      status: (project.sales.cp_deadline && project.sales.payment_type !== 'none') ? 'done' : 'todo', blocking: false, stage: 'cp_approval', completion_type: 'auto',
    });
    tasks.push({
      ...base, id: 'at3a', title: 'Сформировать КП', assignee_role: 'Менеджер',
      status: project.sales.cp_generated ? 'done' : 'todo', blocking: false, stage: 'cp_approval', completion_type: 'auto',
    });
    tasks.push({
      ...base, id: 'at3b', title: 'Отправить КП заказчику', assignee_role: 'Менеджер',
      status: project.sales.cp_status === 'sent' ? 'done' : 'todo', blocking: false, stage: 'cp_approval', completion_type: 'manual',
    });
    tasks.push({
      ...base, id: 'at3c', title: 'Выбрать вариант оплаты', assignee_role: 'Менеджер',
      status: project.sales.payment_type !== 'none' ? 'done' : 'todo', blocking: false, stage: 'cp_approval', completion_type: 'auto',
    });
  }

  if (project.column === 'supply') {
    const sales = project.sales;
    const isClientContract = sales.contract_status === 'client';

    tasks.push({
      ...base, id: 'at4a', title: 'Выбрать тип договора', assignee_role: 'Менеджер',
      status: sales.contract_status !== 'none' ? 'done' : 'todo', blocking: false, stage: 'supply', completion_type: 'auto',
    });

    if (isClientContract) {
      tasks.push({
      ...base, id: 'at4b', title: 'Загрузить договор заказчика', assignee_role: 'Менеджер',
      status: sales.contract_file_uploaded ? 'done' : 'todo', blocking: false, stage: 'supply', completion_type: 'auto',
      requires_attachment: true, attachment_label: 'Договор заказчика',
      attachment_hint: 'Загрузите скан или PDF договора от заказчика. Принимаются форматы: PDF, DOC, DOCX, JPG, PNG. Договор будет проверен AI-ассистентом на соответствие стандартам.',
      });
      tasks.push({
        ...base, id: 'at4c', title: 'AI-проверка договора', assignee_role: 'AI',
        status: sales.ai_contract_review ? 'done' : 'todo', blocking: false, stage: 'supply', completion_type: 'auto',
      });
    } else if (sales.contract_status === 'ours') {
      tasks.push({
        ...base, id: 'at4d', title: 'Сформировать договор', assignee_role: 'Менеджер',
        status: sales.contract_generated ? 'done' : 'todo', blocking: false, stage: 'supply', completion_type: 'auto',
      });
      tasks.push({
      ...base, id: 'at4e', title: 'Загрузить подписанный скан', assignee_role: 'Менеджер',
      status: sales.contract_file_uploaded ? 'done' : 'todo', blocking: false, stage: 'supply', completion_type: 'auto',
      requires_attachment: true, attachment_label: 'Подписанный скан договора',
      attachment_hint: 'Загрузите скан подписанного и заверенного печатью договора обеими сторонами. Формат: PDF или JPG.',
      });
    }

    if (sales.has_advance) {
      tasks.push({
        ...base, id: 'at4f', title: 'Подтвердить получение аванса', assignee_role: 'Менеджер',
        status: sales.advance_payment_confirmed ? 'done' : 'todo', blocking: false, stage: 'supply', completion_type: 'auto',
      });
    }

    // ── Банковская гарантия: воронка статусов рождает задачи ──
    if (sales.bg_required) {
      const bgStatus = sales.bg_status || 'none';
      const bgBase = { ...base, blocking: true, stage: 'supply' as KanbanColumn };

      if (bgStatus === 'none') {
        tasks.push({
          ...bgBase, id: 'at4bg1', title: 'Запросить банковскую гарантию', assignee_role: 'Бухгалтер',
          description: 'Сформировать заявку на выдачу БГ и направить в банк. Комплект: карточка предприятия, отчётность, проект контракта.',
          status: 'todo', completion_type: 'manual',
        });
      } else if (bgStatus === 'requested') {
        tasks.push({
          ...bgBase, id: 'at4bg2', title: 'Проверить готовность БГ в банке', assignee_role: 'Бухгалтер',
          description: 'Уточнить статус заявки в банке, при задержке — эскалировать директору.',
          status: 'todo', completion_type: 'manual',
        });
      } else if (bgStatus === 'rejected') {
        tasks.push({
          ...bgBase, id: 'at4bg3', title: 'Банк отказал в БГ — подобрать другой банк', assignee_role: 'Директор',
          description: 'Отказ банка ставит под угрозу подписание контракта. Срочно проработать альтернативный банк или внести обеспечение деньгами.',
          status: 'todo', completion_type: 'manual', priority: 'high',
        });
      } else if (bgStatus === 'received') {
        tasks.push({
          ...bgBase, id: 'at4bg4', title: 'Загрузить скан банковской гарантии', assignee_role: 'Бухгалтер',
          status: sales.bg_file_uploaded ? 'done' : 'todo', completion_type: 'auto',
          requires_attachment: true, attachment_label: 'Банковская гарантия',
          attachment_hint: 'Загрузите БГ, выданную банком (PDF с ЭЦП или скан). Проверьте, что гарантия зарегистрирована в реестре БГ на zakupki.gov.ru.',
        });
        tasks.push({
          ...bgBase, id: 'at4bg5', title: 'Приложить БГ к контракту и направить заказчику', assignee_role: 'Тендерный специалист',
          status: 'todo', completion_type: 'manual', blocking: false,
        });
      } else if (bgStatus === 'expired') {
        tasks.push({
          ...bgBase, id: 'at4bg6', title: 'Продлить банковскую гарантию', assignee_role: 'Бухгалтер',
          description: 'Срок действия БГ истёк — требуется продление или новая гарантия.',
          status: 'todo', completion_type: 'manual', priority: 'high',
        });
      }

      // Напоминание о продлении за 30 дней до истечения
      if (sales.bg_valid_until && bgStatus === 'received') {
        const left = Math.ceil((new Date(sales.bg_valid_until).getTime() - Date.now()) / 86_400_000);
        if (left <= 30 && left >= 0) {
          tasks.push({
            ...base, id: 'at4bg7', title: `Продлить БГ или закрыть — осталось ${left} дн.`, assignee_role: 'Бухгалтер',
            status: 'todo', blocking: false, stage: 'supply', completion_type: 'manual',
            priority: 'high',
            deadline: sales.bg_valid_until,
          });
        }
      }
    }

    // Возврат обеспечения заявки после торгов
    if (sales.tender_bid_security && sales.tender_result && sales.tender_result !== 'pending') {
      tasks.push({
        ...base, id: 'at4bg8', title: 'Вернуть обеспечение заявки', assignee_role: 'Бухгалтер',
        description: 'Торги завершены — проконтролировать возврат обеспечения заявки со специального счёта.',
        status: sales.tender_bid_security_returned ? 'done' : 'todo', blocking: false, stage: 'supply', completion_type: 'auto',
      });
    }


    tasks.push({
      ...base, id: 'at4g', title: 'Указать документы для следующего этапа', assignee_role: 'Менеджер',
      status: (sales.required_next_stage_docs || []).length > 0 ? 'done' : 'todo', blocking: false, stage: 'supply', completion_type: 'auto',
    });
  }

  if (project.column === 'installation') {
    const prod = project.production;
    const requiredDocs = project.sales.required_next_stage_docs || [];
    const docsUploaded = requiredDocs.length === 0 || requiredDocs.every(d => prod.uploaded_docs[d]);

    tasks.push({
      ...base, id: 'at5a', title: 'Отправить приветственное письмо', assignee_role: 'Менеджер',
      status: prod.welcome_letter_sent ? 'done' : 'todo', blocking: false, stage: 'installation', completion_type: 'auto',
    });
    tasks.push({
      ...base, id: 'at5b', title: 'Заполнить формы запроса счетов', assignee_role: 'Снабжение',
      status: prod.invoice_forms_filled ? 'done' : 'todo', blocking: false, stage: 'installation', completion_type: 'auto',
    });
    tasks.push({
      ...base, id: 'at5c', title: 'Занести в 1С', assignee_role: 'Бухгалтер',
      status: prod.registered_in_1c ? 'done' : 'todo', blocking: false, stage: 'installation', completion_type: 'auto',
    });
    tasks.push({
      ...base, id: 'at5d', title: 'Зарезервировать материалы', assignee_role: 'Инженер',
      status: prod.materials_reserved ? 'done' : 'todo', blocking: false, stage: 'installation', completion_type: 'auto',
    });
    tasks.push({
      ...base, id: 'at5e', title: 'Подготовить документы для подачи заявок', assignee_role: 'Менеджер',
      status: prod.application_docs_ready ? 'done' : 'todo', blocking: false, stage: 'installation', completion_type: 'auto',
      requires_attachment: true, attachment_label: 'Документы для подачи заявок',
      attachment_hint: 'Необходимые документы: доверенность на представителя, копия договора, бланк заявления на организацию канала, документы на собственность/аренду помещения, выписка из ЕГРН (при наличии).',
    });
    if (requiredDocs.length > 0) {
      tasks.push({
        ...base, id: 'at5f', title: 'Загрузить документы производства', assignee_role: 'Менеджер',
        status: docsUploaded ? 'done' : 'todo', blocking: false, stage: 'installation', completion_type: 'auto',
        requires_attachment: true, attachment_label: 'Документы производства',
        attachment_hint: 'Загрузите документы производства согласно списку из предыдущего этапа: проектная документация, спецификации оборудования, лицензии подрядчика, допуски СРО.',
      });
    }

    // ── Пусконаладочные работы (ПНР): каждый пункт чек-листа = задача инженеру ПНР ──
    const pnrList = (prod.pnr_checklist && prod.pnr_checklist.length > 0)
      ? prod.pnr_checklist
      : PNR_CHECKLIST_DEFAULT;
    pnrList.forEach(item => {
      tasks.push({
        ...base, id: `at5-${item.id}`, title: `ПНР: ${item.label}`, assignee_role: 'Инженер ПНР',
        description: item.note || 'Пусконаладочные работы на объекте',
        status: item.done ? 'done' : 'todo', blocking: false, stage: 'installation', completion_type: 'auto',
      });
    });
  }


  if (project.column === 'mounting') {
    tasks.push({
      ...base, id: 'at5-install', title: 'Провести монтаж', assignee_role: 'Монтажная бригада',
      status: project.implementation.installation_photos.length > 0 ? 'done' : 'todo', blocking: false, stage: 'mounting', completion_type: 'manual',
      scheduledDate: project.implementation.installation_date || undefined,
      subtasks: [
        { id: 'st-inst-1', title: 'Подготовить оборудование', done: project.supply.equipment_ready },
        { id: 'st-inst-2', title: 'Провести монтаж', done: project.implementation.installation_photos.length > 0 },
        { id: 'st-inst-3', title: 'Приложить фотографии монтажа', done: project.implementation.installation_photos.length > 0 },
        { id: 'st-inst-4', title: 'Загрузить чертёж БТИ', done: project.implementation.bti_drawing_uploaded },
        { id: 'st-inst-5', title: 'Подписать акт монтажа', done: project.implementation.installation_act_uploaded },
      ],
    });
  }

  if (project.column === 'commissioning') {
    const apps = project.applications;
    const hasTuTt = project.sales.questionnaire_data?.has_tu_tt;

    tasks.push({
      ...base, id: 'at6a', title: 'Подать заявку на организацию каналов', assignee_role: 'Менеджер',
      status: apps.channel_org_approved ? 'done' : 'todo', blocking: false, stage: 'commissioning', completion_type: 'auto',
    });
    tasks.push({
      ...base, id: 'at6b', title: 'Подать заявку на отключение каналов', assignee_role: 'Менеджер',
      status: apps.channel_disconnect_approved ? 'done' : 'todo', blocking: false, stage: 'commissioning', completion_type: 'auto',
    });
    if (!hasTuTt) {
      tasks.push({
        ...base, id: 'at6c', title: 'Подать заявку на ТУ', assignee_role: 'Менеджер',
        status: apps.tu_status === 'approved' ? 'done' : apps.tu_status !== 'none' ? 'in_progress' : 'todo',
        blocking: false, stage: 'commissioning', completion_type: 'auto',
      });
      tasks.push({
        ...base, id: 'at6d', title: 'Подать заявку на ТТ', assignee_role: 'Менеджер',
        status: apps.tt_status === 'approved' ? 'done' : apps.tt_status !== 'none' ? 'in_progress' : 'todo',
        blocking: false, stage: 'commissioning', completion_type: 'auto',
      });
    }
    // Пусконаладка task for engineer
    tasks.push({
      ...base, id: 'at6-commission', title: 'Провести пусконаладку', assignee_role: 'Инженер',
      status: 'todo', blocking: false, stage: 'commissioning', completion_type: 'manual',
      subtasks: [
        { id: 'st-com-1', title: 'Активировать SIM / канал', done: project.implementation.sim_activated },
        { id: 'st-com-2', title: 'Проверить сигнал', done: project.implementation.signal_test_result === 'success' },
        { id: 'st-com-3', title: 'Провести пусконаладку', done: false },
      ],
    });
  }

  if (project.column === 'handover_112') {
    const impl = project.implementation;
    tasks.push({
      ...base, id: 'at7a', title: 'Завершить монтажные работы', assignee_role: 'Инженер',
      status: impl.mounting_complete ? 'done' : 'todo', blocking: false, stage: 'handover_112', completion_type: 'auto',
    });
    tasks.push({
      ...base, id: 'at7b', title: 'Загрузить план БТИ с трассами', assignee_role: 'Инженер',
      status: impl.bti_plan_file ? 'done' : 'todo', blocking: false, stage: 'handover_112', completion_type: 'auto',
      requires_attachment: true, attachment_label: 'План БТИ с трассами',
      attachment_hint: 'Загрузите план БТИ с нанесёнными кабельными трассами и местами установки оборудования. Формат: PDF, DWG или JPG. План должен содержать масштаб и условные обозначения.',
    });
    if (!impl.is_construction) {
      tasks.push({
        ...base, id: 'at7c', title: 'Подать заявку РСО', assignee_role: 'Менеджер',
        status: impl.rso_status === 'approved' ? 'done' : impl.rso_status !== 'none' ? 'in_progress' : 'todo',
        blocking: false, stage: 'handover_112', completion_type: 'auto',
      });
      tasks.push({
        ...base, id: 'at7d', title: 'Активировать каналы связи', assignee_role: 'Менеджер',
        status: impl.channel_activation_email_sent ? 'done' : 'todo', blocking: false, stage: 'handover_112', completion_type: 'auto',
      });
      tasks.push({
        ...base, id: 'at7e', title: 'Подать заявку РСПИ', assignee_role: 'Менеджер',
        status: impl.rspi_status === 'approved' ? 'done' : impl.rspi_status !== 'none' ? 'in_progress' : 'todo',
        blocking: false, stage: 'handover_112', completion_type: 'auto',
      });
    } else {
      tasks.push({
        ...base, id: 'at7f', title: 'Подготовить договор ТО (стройка)', assignee_role: 'Менеджер',
        status: impl.maintenance_prep_contract ? 'done' : 'todo', blocking: false, stage: 'handover_112', completion_type: 'auto',
      });
    }
  }

  if (project.column === 'documents') {
    const ho = project.handover;
    tasks.push({
      ...base, id: 'at8a', title: 'Загрузить акт сдачи-приёмки', assignee_role: 'Менеджер',
      status: ho.acceptance_act ? 'done' : 'todo', blocking: false, stage: 'documents', completion_type: 'auto',
      requires_attachment: true, attachment_label: 'Акт сдачи-приёмки',
      attachment_hint: 'Загрузите подписанный акт сдачи-приёмки выполненных работ (КС-2) и справку о стоимости (КС-3). Обязательны подписи и печати обеих сторон.',
    });
    tasks.push({
      ...base, id: 'at8b', title: 'Подготовить исполнительный чертёж', assignee_role: 'AI',
      status: ho.executive_drawing ? 'done' : 'todo', blocking: false, stage: 'documents', completion_type: 'auto',
    });
    tasks.push({
      ...base, id: 'at8c', title: 'Загрузить закрывающие бухгалтерские документы', assignee_role: 'Бухгалтер',
      status: ho.closing_accounting_docs ? 'done' : 'todo', blocking: false, stage: 'documents', completion_type: 'auto',
      requires_attachment: true, attachment_label: 'Закрывающие бухгалтерские документы',
      attachment_hint: 'Загрузите: счёт-фактуру, акт выполненных работ, товарную накладную (ТОРГ-12), УПД. Все документы должны быть подписаны и заверены печатью.',
    });
    tasks.push({
      ...base, id: 'at8d', title: 'Подготовить сопроводительное письмо', assignee_role: 'Менеджер',
      status: ho.cover_letter ? 'done' : 'todo', blocking: false, stage: 'documents', completion_type: 'auto',
    });
  }

  if (project.column === 'maintenance') {
    const ho = project.handover;
    tasks.push({
      ...base, id: 'at9a', title: 'Загрузить бухгалтерские закрывающие документы', assignee_role: 'Бухгалтер',
      status: ho.accounting_closing_docs ? 'done' : 'todo', blocking: false, stage: 'maintenance', completion_type: 'auto',
      requires_attachment: true, attachment_label: 'Бухгалтерские закрывающие документы',
      attachment_hint: 'Загрузите закрывающие документы за период ТО: акт оказания услуг, счёт-фактуру, акт сверки. Все документы с подписями и печатями.',
    });
    tasks.push({
      ...base, id: 'at9b', title: 'Загрузить счета и акты', assignee_role: 'Менеджер',
      status: ho.invoices_and_acts ? 'done' : 'todo', blocking: false, stage: 'maintenance', completion_type: 'auto',
      requires_attachment: true, attachment_label: 'Счета и акты',
      attachment_hint: 'Загрузите финальные счета на оплату и подписанные акты выполненных работ для закрытия проекта.',
    });
    tasks.push({
      ...base, id: 'at9c', title: 'Подтвердить финальную оплату', assignee_role: 'Менеджер',
      status: ho.final_payment_received ? 'done' : 'todo', blocking: false, stage: 'maintenance', completion_type: 'auto',
    });
    // ТО task for engineer
    tasks.push({
      ...base, id: 'at9-maint', title: 'Провести плановое ТО', assignee_role: 'Инженер',
      status: 'todo', blocking: false, stage: 'maintenance', completion_type: 'manual',
      scheduledDate: project.maintenance.next_service_date || undefined,
      subtasks: [
        { id: 'st-maint-1', title: 'Провести плановое ТО', done: false },
        { id: 'st-maint-2', title: 'Загрузить акт ТО', done: false },
      ],
    });
  }

  if (project.column === 'completed') {
    const ac = project.aftercare;
    const offered = Boolean(ac?.offer_maintenance || ac?.offer_monitoring || ac?.offer_channels || ac?.offer_upgrade);
    tasks.push({
      ...base, id: 'at10a', title: 'Предложить ТО / мониторинг / каналы / модернизацию', assignee_role: 'Менеджер',
      status: offered ? 'done' : 'todo', blocking: false, stage: 'completed', completion_type: 'auto',
    });
    tasks.push({
      ...base, id: 'at10b', title: 'Зафиксировать итог постгарантийного предложения', assignee_role: 'Менеджер',
      status: ac && ac.upsell_status !== 'pending' ? 'done' : 'todo', blocking: false, stage: 'completed', completion_type: 'auto',
    });
    tasks.push({
      ...base, id: 'at10c', title: 'Зафиксировать срок гарантии на объект', assignee_role: 'Инженер',
      status: ac?.warranty_until ? 'done' : 'todo', blocking: false, stage: 'completed', completion_type: 'auto',
    });
  }



  return tasks;
}

export function generateStageTasks(project: Project): ProjectTask[] {
  // 1. Задачи из кода + применённые настройки из Справочника (Паттерны задач проектов)
  const builtin = applyBuiltinPatternSettings(buildBuiltinStageTasks(project), project.column);

  // 2. Дополнительные пользовательские паттерны этапа
  const now = new Date().toISOString();
  const custom = taskPatternsApi.getCustomByStage(project.column).map<ProjectTask>(p => {
    let deadline: string | undefined;
    if (p.days_offset != null) {
      const d = new Date();
      d.setDate(d.getDate() + p.days_offset);
      deadline = d.toISOString().slice(0, 10);
    }
    return {
      id: `pattern-${p.id}`,
      project_id: project.id,
      project_title: project.title,
      title: p.title,
      description: p.description || undefined,
      assignee_role: p.assignee_role,
      status: 'todo',
      blocking: !!p.blocking,
      stage: project.column,
      created_at: now,
      completion_type: p.completion_type,
      source: 'auto',
      priority: p.priority,
      subtasks: [],
      deadline,
    };
  });

  // Prefix task IDs with project ID — guarantees stable, unique keys across screens
  // so that task_status_overrides сохранённые в /tasks применяются и в карточке проекта.
  return [...builtin, ...custom].map(t => ({ ...t, id: `${project.id}-${t.id}` }));
}

/** Generate tasks from ALL projects at once (for /tasks screen) */
export function generateAllProjectTasks(projects: Project[]): ProjectTask[] {
  const allTasks: ProjectTask[] = [];
  for (const p of projects) {
    const tasks = generateStageTasks(p);
    for (const t of tasks) {
      allTasks.push(t);
    }
  }
  return allTasks;
}

/**
 * Keep the shared task pool aligned with the project board. Unknown project IDs
 * are retained because monthly-service tasks intentionally use reserved IDs.
 */
export function filterCancelledProjectTasks(tasks: ProjectTask[], projects: Project[]): ProjectTask[] {
  const closedProjectIds = new Set(
    projects
      .filter((project) => project.column === 'completed' || project.column === 'cancelled' || project.column === 'archived')
      .map((project) => String(project.id)),
  );
  return tasks.filter((task) => !closedProjectIds.has(String(task.project_id)));
}

export function isStageCompleted(project: Project, stage: KanbanColumn): boolean {
  return getColumnIndex(project.column) > getColumnIndex(stage);
}
