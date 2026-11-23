// ── Mock data for References (Справочники) ──

export interface PriceItem {
  id: string;
  name: string;
  unit: string;
  price: number;
  note: string;
  category: string;
}

// ── Category tree ──
export interface RefCategory {
  id: string;
  group: string;
  label: string;
  icon: string;
}

export const refCategories: RefCategory[] = [
  { id: 'price-equipment', group: 'Прайс', label: 'Оборудование', icon: 'Package' },
  { id: 'price-integration', group: 'Прайс', label: 'Услуги сопряжения', icon: 'Cable' },
  { id: 'price-installation', group: 'Прайс', label: 'Монтаж и ПНР', icon: 'Hammer' },
  { id: 'price-design', group: 'Прайс', label: 'Проектирование', icon: 'PenTool' },
  { id: 'price-maintenance', group: 'Прайс', label: 'Техобслуживание', icon: 'Wrench' },
  { id: 'price-channels', group: 'Прайс', label: 'Каналы связи', icon: 'Radio' },
  { id: 'price-from-cp', group: 'Прайс', label: 'Из КП', icon: 'ClipboardList' },
  { id: 'roles', group: 'Система', label: 'Роли', icon: 'Shield' },
  { id: 'task-patterns', group: 'Задачи', label: 'Паттерны задач проектов', icon: 'ListChecks' },
  { id: 'monthly-task-patterns', group: 'Задачи', label: 'Паттерны задач ТО', icon: 'Repeat' },
  { id: 'mounting-checklists', group: 'Задачи', label: 'Чек-листы монтажа', icon: 'ClipboardCheck' },
  { id: 'legal-entities', group: 'Документы', label: 'Юр. лица и реквизиты', icon: 'Building2' },
  { id: 'doc-templates', group: 'Шаблоны', label: 'Документы', icon: 'Receipt' },
];

// ── Data from XLSX ──

export const mockPriceItems: PriceItem[] = [
  // Оборудование
  { id: 'eq-1', name: 'РСПИ ПАК Стрелец Мониторинг исп.2Т запрограммированный на адрес Объекта', unit: 'комплект', price: 299376, note: 'Срок поставки 40 рабочих дней', category: 'price-equipment' },
  { id: 'eq-2', name: 'Комплект Блока акустического оповещения БАО-300', unit: 'комплект', price: 297500, note: 'Срок поставки 20 рабочих дней', category: 'price-equipment' },
  { id: 'eq-3', name: 'Доп. коллинеарная выносная антенна (включая настенное крепление, до 30 м антенного кабеля)', unit: 'комплект', price: 16500, note: '', category: 'price-equipment' },
  { id: 'eq-4', name: 'Блок управления универсальный БУУ-02 П-166Ц', unit: 'комплект', price: 229500, note: '', category: 'price-equipment' },
  { id: 'eq-5', name: 'БСМС-VT исп.К — Блок сопряжения для организации резервного канала связи', unit: 'комплект', price: 208700, note: '', category: 'price-equipment' },
  { id: 'eq-6', name: 'Блок ТАНДЕМ — Устройство оконечное объектовое «Стрелец-Интеграл»', unit: 'комплект', price: 103680, note: '', category: 'price-equipment' },

  // Услуги сопряжения
  { id: 'int-1', name: 'Оформление документации для получения протокола о сопряжении ОСО с РСО в ГБУ «Система 112»', unit: 'комплекс', price: 15000, note: '', category: 'price-integration' },
  { id: 'int-2', name: 'Расходные материалы', unit: 'комплект', price: 6980, note: '', category: 'price-integration' },
  { id: 'int-3', name: 'Монтажные и пусконаладочные работы', unit: 'комплекс', price: 25820, note: '', category: 'price-integration' },

  // Монтаж и ПНР
  { id: 'ins-1', name: 'Оформление документации и помощь при сдаче в ГБУ Система 112', unit: 'комплекс', price: 15000, note: '', category: 'price-installation' },
  { id: 'ins-2', name: 'Расходные материалы', unit: 'комплект', price: 6400, note: '', category: 'price-installation' },
  { id: 'ins-3', name: 'Работы по монтажу и пусконаладке «Стрелец-Мониторинг» исп.2Т (с прокладкой до 5 м силового кабеля)', unit: 'комплекс', price: 56550, note: '', category: 'price-installation' },
  { id: 'ins-4', name: 'Работы по установке доп. коллинеарной выносной антенны (включая прокладку антенного кабеля до 30 м)', unit: 'комплекс', price: 23800, note: '', category: 'price-installation' },

  // Проектирование
  { id: 'des-1', name: 'Разработка проектной документации РСО', unit: 'комплекс', price: 48500, note: 'Срок разработки 30 рабочих дней', category: 'price-design' },
  { id: 'des-2', name: 'Разработка проектной документации на установку объектовой системы передачи извещений о пожаре', unit: 'комплекс', price: 45900, note: 'Срок разработки 30 рабочих дней', category: 'price-design' },

  // ТО
  { id: 'mt-1', name: 'ТО РСПИ', unit: 'услуга', price: 5140, note: 'Стоимость за календарный месяц', category: 'price-maintenance' },
  { id: 'mt-2', name: 'ТО системы сопряжения', unit: 'услуга', price: 5000, note: 'Стоимость за календарный месяц', category: 'price-maintenance' },

  // Каналы связи
  { id: 'ch-1', name: 'Предоставление резервного канала системы передачи извещений (СПИ)', unit: 'канал', price: 4150, note: 'РСПИ', category: 'price-channels' },
  { id: 'ch-2', name: 'Разовый платеж за организацию VPN-канала', unit: 'канал', price: 30000, note: 'РСО', category: 'price-channels' },
  { id: 'ch-3', name: 'Ежемесячная абонентская плата за канал связи (основной и резервный)', unit: 'канал', price: 15000, note: 'РСО, стоимость за месяц', category: 'price-channels' },
];
