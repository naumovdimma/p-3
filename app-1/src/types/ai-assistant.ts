import type { KanbanColumn } from './project';

export type AIInsightLevel = 'critical' | 'warning' | 'info' | 'success';

export interface AIInsight {
  id: string;
  level: AIInsightLevel;
  title: string;
  problem: string;
  solution: string;
  actionLabel?: string;
  actionId?: string;
}

export interface AIQuickAction {
  id: string;
  label: string;
  icon: 'FileCheck' | 'FileText' | 'Camera' | 'Search' | 'Shield' | 'Package' | 'Wrench' | 'AlertTriangle' | 'DollarSign' | 'ClipboardCheck' | 'MapPin' | 'Wifi' | 'Clock';
  description: string;
}

export interface AIStageConfig {
  roleName: string;
  roleDescription: string;
  quickActions: AIQuickAction[];
}

export const STAGE_AI_CONFIG: Record<KanbanColumn, AIStageConfig> = {
  incoming: {
    roleName: 'Координатор',
    roleDescription: 'Помогаю организовать первичный контакт и замер',
    quickActions: [
      { id: 'incoming_check_dup', label: 'Проверить дубликаты', icon: 'Search', description: 'По адресу и телефону' },
      { id: 'incoming_schedule', label: 'Подобрать дату замера', icon: 'Clock', description: 'Свободные окна инженеров' },
    ],
  },
  sales_quiz: {
    roleName: 'Сметчик',
    roleDescription: 'Помогаю заполнить анкету и сформировать ТЗ',
    quickActions: [
      { id: 'quiz_spec', label: 'Сгенерировать спецификацию', icon: 'FileText', description: 'На основе данных анкеты' },
      { id: 'quiz_photo_check', label: 'Проверить фото объекта', icon: 'Camera', description: 'Vision-анализ' },
      { id: 'quiz_similar', label: 'Похожие проекты', icon: 'Search', description: 'Из базы завершённых' },
    ],
  },
  cp_approval: {
    roleName: 'Сметчик и Юрист',
    roleDescription: 'Помогаю упаковать сделку и избежать юридических ошибок',
    quickActions: [
      { id: 'cp_contract_check', label: 'Проверить договор', icon: 'Shield', description: 'Анализ рисков' },
      { id: 'cp_auction_hint', label: 'Подсказка по аукциону', icon: 'Search', description: 'Похожие тендеры' },
      { id: 'cp_docs_check', label: 'Проверить документы', icon: 'FileCheck', description: 'Комплектность' },
    ],
  },
  supply: {
    roleName: 'Логист и Контролёр',
    roleDescription: 'Контролирую цены, сроки и соответствие счетов',
    quickActions: [
      { id: 'supply_invoice_check', label: 'Сверить счёт со сметой', icon: 'DollarSign', description: 'OCR-анализ' },
      { id: 'supply_stock_search', label: 'Найти альтернативы', icon: 'Search', description: 'Поиск на складах' },
      { id: 'supply_passport_ocr', label: 'Распознать паспорт', icon: 'Camera', description: 'Серийные номера' },
    ],
  },
  installation: {
    roleName: 'Технадзор',
    roleDescription: 'Удалённый контроль качества монтажных работ',
    quickActions: [
      { id: 'install_photo_check', label: 'Проверить фотоотчёт', icon: 'Camera', description: 'Vision-анализ' },
      { id: 'install_video_check', label: 'Проверить видеоссылку', icon: 'ClipboardCheck', description: 'Доступность и длительность' },
    ],
  },
  mounting: {
    roleName: 'Технадзор монтажа',
    roleDescription: 'Контролирую ход монтажных работ и качество фотоотчёта',
    quickActions: [
      { id: 'mount_photo_check', label: 'Проверить фотоотчёт', icon: 'Camera', description: 'Vision-анализ' },
      { id: 'mount_act_check', label: 'Проверить акт монтажа', icon: 'ClipboardCheck', description: 'Комплектность' },
    ],
  },
  commissioning: {
    roleName: 'Инженер связи',
    roleDescription: 'Помогаю настроить каналы связи и протестировать сигнал',
    quickActions: [
      { id: 'comm_ip_validate', label: 'Проверить IP/подсеть', icon: 'Wifi', description: 'Валидация настроек' },
      { id: 'comm_signal_diag', label: 'Диагностика сигнала', icon: 'Shield', description: 'Анализ проблем связи' },
    ],
  },
  handover_112: {
    roleName: 'Делопроизводитель',
    roleDescription: 'Контроль процесса сдачи и работы с 112',
    quickActions: [
      { id: 'handover_address_check', label: 'Сверить адреса', icon: 'MapPin', description: 'Протокол vs договор' },
      { id: 'handover_deadline', label: 'Прогноз сроков', icon: 'Clock', description: 'На основе статистики' },
    ],
  },
  documents: {
    roleName: 'Делопроизводитель',
    roleDescription: 'Минимизация ошибок в документах и контроль сроков',
    quickActions: [
      { id: 'docs_check', label: 'Проверить документы', icon: 'FileCheck', description: 'Комплектность' },
      { id: 'docs_payment', label: 'Контроль оплаты', icon: 'DollarSign', description: 'Статус задолженности' },
    ],
  },
  maintenance: {
    roleName: 'Аналитик и Сервис-менеджер',
    roleDescription: 'Удержание клиента и предотвращение аварий',
    quickActions: [
      { id: 'maint_debt_check', label: 'Детектор дебиторки', icon: 'DollarSign', description: 'Анализ платежей' },
      { id: 'maint_failure_analysis', label: 'Анализ поломок', icon: 'Wrench', description: 'Паттерны сработок' },
      { id: 'maint_signal_check', label: 'Проверить связь', icon: 'Wifi', description: 'Статус мониторинга' },
    ],
  },
  completed: {
    roleName: 'Ассистент',
    roleDescription: 'Проект завершён',
    quickActions: [],
  },
  cancelled: {
    roleName: 'Ассистент',
    roleDescription: 'Проект закрыт',
    quickActions: [],
  },
  archived: {
    roleName: 'Архив',
    roleDescription: 'Дальнейшее сотрудничество не планируется',
    quickActions: [],
  },
};
