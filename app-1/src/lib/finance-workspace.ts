import type { PeriodRange } from '@/types/finance-workspace';
import type { MonthlyProject } from '@/types/monthly-project';

export const money = (value: number) => new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency: 'RUB', maximumFractionDigits: 0,
}).format(value);

export const shortMoney = (value: number) => new Intl.NumberFormat('ru-RU', {
  notation: 'compact', maximumFractionDigits: 1,
}).format(value) + ' ₽';

export const shortDate = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString('ru-RU', {
  day: 'numeric', month: 'short', year: 'numeric',
});

export function inPeriod(date: string, period: PeriodRange) {
  return date >= period.start && date <= period.end;
}

export function monthlyProjectsForClosingMonth(projects: MonthlyProject[], month: string) {
  const [year, monthNumber] = month.split('-').map(Number);
  if (!year || !monthNumber) return [];
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(new Date(year, monthNumber, 0).getDate()).padStart(2, '0')}`;
  return projects.filter((project) => project.lifecycle_state !== 'terminated'
    && !['cp', 'contract_draft', 'draft', 'completed', 'archived'].includes(project.status)
    && project.contract_start_date <= monthEnd && project.contract_end_date >= monthStart);
}

export function localDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function currentPeriod(mode: PeriodRange['mode'] = 'month'): PeriodRange {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const monthStart = new Date(year, month, 1);
  const monthEnd = new Date(year, month + 1, 0);
  const start = mode === 'year' ? new Date(year, 0, 1)
    : mode === 'quarter' ? new Date(year, Math.floor(month / 3) * 3, 1) : monthStart;
  const end = mode === 'year' ? new Date(year, 11, 31)
    : mode === 'quarter' ? new Date(year, Math.floor(month / 3) * 3 + 3, 0) : monthEnd;
  return { mode, start: localDateKey(start), end: localDateKey(end) };
}

export const paymentStatusLabels = {
  scheduled: 'Запланирован', expected: 'Ожидается', paid: 'Оплачен', overdue: 'Просрочен', cancelled: 'Отменён',
} as const;

export const closingStatusLabels = {
  waiting: 'Ожидает формирования', ready: 'Готов к закрытию', processing: 'В обработке',
  documents: 'Документы сформированы', closed: 'Закрыт', error: 'Ошибка',
} as const;

export const documentStatusLabels = {
  not_created: 'Не сформирован', created: 'Сформирован', sent: 'Отправлен',
  signed: 'Подписан', attention: 'Требует внимания', error: 'Ошибка',
} as const;

export const pillTone = (status: string) => {
  if (['paid', 'closed', 'signed', 'stable'].includes(status)) return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (['overdue', 'error', 'risk'].includes(status)) return 'border-red-200 bg-red-50 text-red-700';
  if (['attention', 'expected', 'ready', 'waiting', 'scheduled'].includes(status)) return 'border-amber-200 bg-amber-50 text-amber-700';
  if (['cancelled'].includes(status)) return 'border-slate-200 bg-slate-100 text-slate-600';
  return 'border-blue-200 bg-blue-50 text-blue-700';
};
