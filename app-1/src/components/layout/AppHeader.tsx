import { useState, useEffect } from 'react';
import { useLocation } from '@/lib/router-compat';
import { User, Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NotificationsBell } from '@/components/notifications/NotificationsBell';

const routeTitles: Record<string, string> = {
  '/': 'Проекты',
  '/finance': 'Дашборд',
  '/finance-workspace': 'Финансы',
  '/leads': 'База лидов',
  '/warehouse': 'Складской учёт',
  '/chat': 'Чат',
  '/settings': 'Настройки',
  '/tasks': 'Задачи',
  '/documents': 'Документы',
  '/references': 'Справочники',
  '/monthly': 'Ежемесячные услуги',
  '/objects': 'Объекты',
  '/team': 'Команда',
};

interface Props {
  onOpenMobileNav?: () => void;
}

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function formatDate(d: Date): string {
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}

function formatTime(d: Date): string {
  return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

export function AppHeader({ onOpenMobileNav }: Props) {
  const location = useLocation();
  const now = useClock();
  const title = routeTitles[location.pathname] || 'Страница';
  const showPageTitle = location.pathname !== '/finance-workspace';

  return (
    <header className="flex items-center justify-between px-4 md:px-6 h-14 border-b border-border bg-card shrink-0 gap-2">
      <div className="flex items-center gap-2 min-w-0">
        {onOpenMobileNav && (
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 md:hidden shrink-0 -ml-1"
            onClick={onOpenMobileNav}
            aria-label="Открыть меню"
          >
            <Menu size={20} />
          </Button>
        )}
        {showPageTitle && <h1 className="typo-h1 truncate">{title}</h1>}
      </div>

      <div className="flex items-center gap-2 md:gap-3 shrink-0">
        {/* Date & time */}
        <span className="typo-descriptor hidden lg:block whitespace-nowrap">
          {formatDate(now)}
        </span>
        <span className="typo-text font-medium tabular-nums hidden sm:inline">
          {formatTime(now)}
        </span>

        <div className="w-px h-6 bg-border mx-1 hidden sm:block" />

        {/* Actions */}
        <NotificationsBell />
        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
          <User size={16} />
        </div>
      </div>
    </header>
  );
}
