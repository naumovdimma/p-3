// АВТО-КАТАЛОГ встроенных задач.
// Задачи, зашитые в коде (generateStageTasks / buildStageTasks), описаны здесь,
// чтобы их можно было видеть и настраивать в Справочнике → Паттерны задач.
// builtin_id должен совпадать с id задачи в коде.

export interface BuiltinTaskDef {
  builtin_id: string;
  /** KanbanColumn для проектов или `monthly:<status>` для ежемесячных услуг */
  stage: string;
  title: string;
  assignee_role: string;
  completion_type: 'auto' | 'manual';
  blocking: boolean;
  priority: 'high' | 'medium' | 'low';
  sort_order: number;
  description?: string;
  /** id задачи в коде дополняется динамическим суффиксом (цикл и т.п.) */
  dynamic?: boolean;
}

export const BUILTIN_PROJECT_TASKS: BuiltinTaskDef[] = [
  { builtin_id: 'at1', stage: 'incoming', title: "Назначить ответственного менеджера", assignee_role: "Гл. менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 1 },
  { builtin_id: 'at2', stage: 'sales_quiz', title: "Заполнить анкету-опросник", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 2 },
  { builtin_id: 'at2b', stage: 'sales_quiz', title: "Загрузить фото с объекта", assignee_role: "Инженер", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 3 },
  { builtin_id: 'at2c', stage: 'sales_quiz', title: "Выбрать тип договора", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 4 },
  { builtin_id: 'at2d', stage: 'sales_quiz', title: "Запросить монтажника", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 5 },
  { builtin_id: 'at2e', stage: 'sales_quiz', title: "Назначение монтажника техдиром", assignee_role: "Тех. директор", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 6 },
  { builtin_id: 'at2f', stage: 'sales_quiz', title: "Отправить список сотрудников клиенту", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 7 },
  { builtin_id: 'at3', stage: 'cp_approval', title: "Заполнить конструктор КП", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 8 },
  { builtin_id: 'at3a', stage: 'cp_approval', title: "Сформировать КП", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 9 },
  { builtin_id: 'at3b', stage: 'cp_approval', title: "Отправить КП заказчику", assignee_role: "Менеджер", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 10 },
  { builtin_id: 'at3c', stage: 'cp_approval', title: "Выбрать вариант оплаты", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 11 },
  { builtin_id: 'at4a', stage: 'supply', title: "Выбрать тип договора", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 12 },
  { builtin_id: 'at4b', stage: 'supply', title: "Загрузить договор заказчика", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 13 },
  { builtin_id: 'at4c', stage: 'supply', title: "AI-проверка договора", assignee_role: "AI", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 14 },
  { builtin_id: 'at4d', stage: 'supply', title: "Сформировать договор", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 15 },
  { builtin_id: 'at4e', stage: 'supply', title: "Загрузить подписанный скан", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 16 },
  { builtin_id: 'at4f', stage: 'supply', title: "Подтвердить получение аванса", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 17 },
  { builtin_id: 'at4bg1', stage: 'supply', title: "Запросить банковскую гарантию", assignee_role: "Бухгалтер", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 18, description: "Сформировать заявку на выдачу БГ и направить в банк. Комплект: карточка предприятия, отчётность, проект контракта." },
  { builtin_id: 'at4bg2', stage: 'supply', title: "Проверить готовность БГ в банке", assignee_role: "Бухгалтер", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 19, description: "Уточнить статус заявки в банке, при задержке — эскалировать директору." },
  { builtin_id: 'at4bg3', stage: 'supply', title: "Банк отказал в БГ — подобрать другой банк", assignee_role: "Директор", completion_type: 'manual', blocking: false, priority: 'high', sort_order: 20, description: "Отказ банка ставит под угрозу подписание контракта. Срочно проработать альтернативный банк или внести обеспечение деньгами." },
  { builtin_id: 'at4bg4', stage: 'supply', title: "Загрузить скан банковской гарантии", assignee_role: "Бухгалтер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 21 },
  { builtin_id: 'at4bg5', stage: 'supply', title: "Приложить БГ к контракту и направить заказчику", assignee_role: "Тендерный специалист", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 22 },
  { builtin_id: 'at4bg6', stage: 'supply', title: "Продлить банковскую гарантию", assignee_role: "Бухгалтер", completion_type: 'manual', blocking: false, priority: 'high', sort_order: 23, description: "Срок действия БГ истёк — требуется продление или новая гарантия." },
  { builtin_id: 'at4bg7', stage: 'supply', title: "Продлить БГ или закрыть", assignee_role: "Бухгалтер", completion_type: 'manual', blocking: false, priority: 'high', sort_order: 24 },
  { builtin_id: 'at4bg8', stage: 'supply', title: "Вернуть обеспечение заявки", assignee_role: "Бухгалтер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 25, description: "Торги завершены — проконтролировать возврат обеспечения заявки со специального счёта." },
  { builtin_id: 'at4g', stage: 'supply', title: "Указать документы для следующего этапа", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 26 },
  { builtin_id: 'at5a', stage: 'installation', title: "Отправить приветственное письмо", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 27 },
  { builtin_id: 'at5b', stage: 'installation', title: "Заполнить формы запроса счетов", assignee_role: "Снабжение", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 28 },
  { builtin_id: 'at5c', stage: 'installation', title: "Занести в 1С", assignee_role: "Бухгалтер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 29 },
  { builtin_id: 'at5d', stage: 'installation', title: "Зарезервировать материалы", assignee_role: "Инженер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 30 },
  { builtin_id: 'at5e', stage: 'installation', title: "Подготовить документы для подачи заявок", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 31 },
  { builtin_id: 'at5f', stage: 'installation', title: "Загрузить документы производства", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 32 },
  { builtin_id: 'at5-install', stage: 'mounting', title: "Провести монтаж", assignee_role: "Монтажная бригада", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 33 },
  { builtin_id: 'at6a', stage: 'commissioning', title: "Подать заявку на организацию каналов", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 34 },
  { builtin_id: 'at6b', stage: 'commissioning', title: "Подать заявку на отключение каналов", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 35 },
  { builtin_id: 'at6c', stage: 'commissioning', title: "Подать заявку на ТУ", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 36 },
  { builtin_id: 'at6d', stage: 'commissioning', title: "Подать заявку на ТТ", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 37 },
  { builtin_id: 'at6-commission', stage: 'commissioning', title: "Провести пусконаладку", assignee_role: "Инженер", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 38 },
  { builtin_id: 'at7a', stage: 'handover_112', title: "Завершить монтажные работы", assignee_role: "Инженер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 39 },
  { builtin_id: 'at7b', stage: 'handover_112', title: "Загрузить план БТИ с трассами", assignee_role: "Инженер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 40 },
  { builtin_id: 'at7c', stage: 'handover_112', title: "Подать заявку РСО", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 41 },
  { builtin_id: 'at7d', stage: 'handover_112', title: "Активировать каналы связи", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 42 },
  { builtin_id: 'at7e', stage: 'handover_112', title: "Подать заявку РСПИ", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 43 },
  { builtin_id: 'at7f', stage: 'handover_112', title: "Подготовить договор ТО (стройка)", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 44 },
  { builtin_id: 'at8a', stage: 'documents', title: "Загрузить акт сдачи-приёмки", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 45 },
  { builtin_id: 'at8b', stage: 'documents', title: "Подготовить исполнительный чертёж", assignee_role: "AI", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 46 },
  { builtin_id: 'at8c', stage: 'documents', title: "Загрузить закрывающие бухгалтерские документы", assignee_role: "Бухгалтер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 47 },
  { builtin_id: 'at8d', stage: 'documents', title: "Подготовить сопроводительное письмо", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 48 },
  { builtin_id: 'at9a', stage: 'maintenance', title: "Загрузить бухгалтерские закрывающие документы", assignee_role: "Бухгалтер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 49 },
  { builtin_id: 'at9b', stage: 'maintenance', title: "Загрузить счета и акты", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 50 },
  { builtin_id: 'at9c', stage: 'maintenance', title: "Подтвердить финальную оплату", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 51 },
  { builtin_id: 'at9-maint', stage: 'maintenance', title: "Провести плановое ТО", assignee_role: "Инженер", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 52 },
  { builtin_id: 'at10a', stage: 'completed', title: "Предложить ТО / мониторинг / каналы / модернизацию", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 53 },
  { builtin_id: 'at10b', stage: 'completed', title: "Зафиксировать итог постгарантийного предложения", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 54 },
  { builtin_id: 'at10c', stage: 'completed', title: "Зафиксировать срок гарантии на объект", assignee_role: "Инженер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 55 },
];

export const BUILTIN_MONTHLY_TASKS: BuiltinTaskDef[] = [
  { builtin_id: 'cp-build', stage: 'monthly:cp', title: "Подготовить КП на ежемесячные услуги", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 1 },
  { builtin_id: 'cp-path', stage: 'monthly:cp', title: "Определить путь: прямой договор / аукцион", assignee_role: "Менеджер", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 2 },
  { builtin_id: 'cp-approve', stage: 'monthly:cp', title: "Согласовать КП с заказчиком", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 3 },
  { builtin_id: 'ct-draft', stage: 'monthly:contract_draft', title: "Подготовить проект договора по согласованному КП", assignee_role: "Менеджер", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 4 },
  { builtin_id: 'ct-requisites', stage: 'monthly:contract_draft', title: "Заполнить реквизиты заказчика (ИНН, БИК, счёт)", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 5 },
  { builtin_id: 'ct-agree', stage: 'monthly:contract_draft', title: "Согласование договора / подготовка аукциона", assignee_role: "Нач. админ. отдела", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 6 },
  { builtin_id: 'ct-auction', stage: 'monthly:contract_draft', title: "Аукцион: подача, игра, проверка контракта", assignee_role: "Нач. админ. отдела", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 7, description: "Только для аукционного пути" },
  { builtin_id: 'sign-upload', stage: 'monthly:draft', title: "Загрузить подписанный договор", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 8, description: "PDF/скан подписанного договора — прикрепите файл" },
  { builtin_id: 'sign-contract', stage: 'monthly:draft', title: "Подтвердить подписание договора (ЭДО или бумага)", assignee_role: "Нач. админ. отдела", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 9, description: "Отметьте после получения подписей обеих сторон" },
  { builtin_id: 'sign-dates', stage: 'monthly:draft', title: "Зафиксировать срок действия договора", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 10 },
  { builtin_id: 'ws-engineer', stage: 'monthly:work_start', title: "Назначить ответственного инженера", assignee_role: "Нач. тех. отдела", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 11 },
  { builtin_id: 'setup-ip', stage: 'monthly:work_start', title: "Внести IP в базу и подключить канал связи", assignee_role: "Нач. тех. отдела", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 12 },
  { builtin_id: 'setup-to-base', stage: 'monthly:work_start', title: "Если ТО входит — внести объект в базу «Тех. обслуживание»", assignee_role: "Нач. тех. отдела", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 13 },
  { builtin_id: 'setup-docs', stage: 'monthly:work_start', title: "Подготовить пакет документов по договору, распечатать журналы", assignee_role: "Менеджер", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 14 },
  { builtin_id: 'setup-assign', stage: 'monthly:work_start', title: "Распределить адреса по объектам", assignee_role: "Нач. админ. отдела", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 15 },
  { builtin_id: 'setup-addresses', stage: 'monthly:work_start', title: "Добавить адреса объектов", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 16 },
  { builtin_id: 'fm-journals', stage: 'monthly:work_start', title: "Забрать журналы, подписанные контракты и закрывающие в офисе", assignee_role: "Инженер", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 17 },
  { builtin_id: 'fm-call', stage: 'monthly:work_start', title: "Позвонить безопаснику, познакомиться, согласовать дату выезда", assignee_role: "Инженер", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 18 },
  { builtin_id: 'primary-survey', stage: 'monthly:work_start', title: "Выезд на объект: ТО, журнал, испытания (фото/видео)", assignee_role: "Инженер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 19 },
  { builtin_id: 'ws-survey-file', stage: 'monthly:work_start', title: "Прикрепить анкету выезда (файл таблицы)", assignee_role: "Инженер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 20 },
  { builtin_id: 'ws-photo', stage: 'monthly:work_start', title: "Фотофиксация оборудования при первичном осмотре", assignee_role: "Инженер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 21 },
  { builtin_id: 'ws-journal', stage: 'monthly:work_start', title: "Завести журнал ТО и подписать у заказчика", assignee_role: "Инженер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 22 },
  { builtin_id: 'ws-scheme', stage: 'monthly:work_start', title: "Схема подключения и перечень IP-адресов объекта", assignee_role: "Нач. тех. отдела", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 23 },
  { builtin_id: 'ws-protocol', stage: 'monthly:work_start', title: "Протоколы испытаний и пусконаладки", assignee_role: "Инженер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 24 },
  { builtin_id: 'first-cycle', stage: 'monthly:work_start', title: "Открыть первый расчётный цикл", assignee_role: "Система", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 25 },
  { builtin_id: 'fm-closing', stage: 'monthly:work_start', title: "Подготовить закрывающие документы", assignee_role: "Менеджер", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 26 },
  { builtin_id: 'first-docs', stage: 'monthly:work_start', title: "Выставить счёт и акт за первый месяц", assignee_role: "Пом. бухгалтера", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 27 },
  { builtin_id: 'first-paid', stage: 'monthly:work_start', title: "Оплата первого месяца", assignee_role: "Пом. бухгалтера", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 28 },
  { builtin_id: 'cycle-open', stage: 'monthly:recurring', title: "Цикл открыт", assignee_role: "Система", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 29 },
  { builtin_id: 'rc-pickup', stage: 'monthly:recurring', title: "Забрать документы перед выездом (при ЭДО — электронно)", assignee_role: "Инженер", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 30, dynamic: true },
  { builtin_id: 'cycle-visit', stage: 'monthly:recurring', title: "Подтвердить выезд на объект", assignee_role: "Инженер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 31, dynamic: true },
  { builtin_id: 'cycle-to-confirm', stage: 'monthly:recurring', title: "Подтвердить проведение ТО", assignee_role: "Инженер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 32, dynamic: true },
  { builtin_id: 'survey', stage: 'monthly:recurring', title: "Выезд: ТО, заполнение журнала, испытания (фото журнала, видео)", assignee_role: "Инженер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 33 },
  { builtin_id: 'rc-closing', stage: 'monthly:recurring', title: "Подготовить закрывающие документы", assignee_role: "Менеджер", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 34, dynamic: true },
  { builtin_id: 'docs', stage: 'monthly:recurring', title: "Выставить счёт (последний день месяца или дата по договору)", assignee_role: "Пом. бухгалтера", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 35 },
  { builtin_id: 'paid', stage: 'monthly:recurring', title: "Отметить оплату", assignee_role: "Пом. бухгалтера", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 36 },
  { builtin_id: 'invoice', stage: 'monthly:payment', title: "Счёт и закрывающие направлены заказчику", assignee_role: "Пом. бухгалтера", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 37 },
  { builtin_id: 'pm-check', stage: 'monthly:payment', title: "Контроль получения счёта и закрывающих, проверка правильности", assignee_role: "Менеджер", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 38, dynamic: true },
  { builtin_id: 'paid', stage: 'monthly:payment', title: "Оплата поступила", assignee_role: "Пом. бухгалтера", completion_type: 'manual', blocking: false, priority: 'medium', sort_order: 39 },
  { builtin_id: 'warning-letter', stage: 'monthly:payment', title: "Просрочка: письмо с предупреждением об отключении", assignee_role: "Менеджер", completion_type: 'auto', blocking: false, priority: 'medium', sort_order: 40, description: "Через 2 недели просрочки или по условиям договора" },
];

export const BUILTIN_TASKS: BuiltinTaskDef[] = [...BUILTIN_PROJECT_TASKS, ...BUILTIN_MONTHLY_TASKS];

/** Стабильный отрицательный id паттерна для встроенной задачи. */
export function builtinPatternId(builtinId: string, stage: string): number {
  const key = `${stage}|${builtinId}`;
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return -(Math.abs(h) % 900_000_000 + 1);
}
