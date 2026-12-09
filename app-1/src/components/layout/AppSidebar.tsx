import { useState } from 'react';
import { useLocation } from '@/lib/router-compat';
import { Link } from '@tanstack/react-router';
import {
  LayoutDashboard, Users, Settings, ChevronLeft, ChevronRight,
  ShieldCheck, Warehouse, TrendingUp, BookOpen, LogOut, Wrench, MessageSquare, X, Repeat, Building2, Wallet, DraftingCompass,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useRole, UserRole, ROLE_LABELS } from '@/contexts/RoleContext';
import { useAuth } from '@/contexts/AuthContext';

interface NavItem {
  title: string;
  path: string;
  icon: typeof LayoutDashboard;
  roles: UserRole[];
}

const navItems: NavItem[] = [
  { title: 'Дашборд', path: '/finance', icon: TrendingUp, roles: ['director', 'deputy_director', 'chief_accountant', 'accountant', 'admin'] },
  { title: 'Проекты', path: '/', icon: LayoutDashboard, roles: ['director', 'deputy_director', 'head_manager', 'object_manager', 'tech_director', 'agent', 'tender_specialist'] },
  { title: 'Ежемесячные услуги', path: '/monthly', icon: Repeat, roles: ['director', 'deputy_director', 'head_manager', 'object_manager', 'tech_director', 'engineer', 'chief_accountant', 'accountant', 'admin', 'service_engineer'] },
  { title: 'Финансы', path: '/finance-workspace', icon: Wallet, roles: ['director', 'deputy_director', 'chief_accountant', 'accountant', 'admin'] },
  { title: 'Лиды', path: '/leads', icon: Users, roles: ['director', 'deputy_director', 'head_manager', 'agent'] },
  { title: 'Задачи', path: '/tasks', icon: Wrench, roles: ['director', 'deputy_director', 'tech_director', 'engineer', 'designer', 'chief_accountant', 'accountant', 'supply', 'commissioning_engineer', 'service_engineer', 'installation_team', 'tender_specialist'] },
  { title: 'Чат', path: '/chat', icon: MessageSquare, roles: ['director', 'deputy_director', 'head_manager', 'object_manager', 'tech_director', 'engineer', 'designer', 'chief_accountant', 'accountant', 'supply', 'tender_specialist', 'commissioning_engineer', 'service_engineer', 'installation_team'] },
  { title: 'Объекты', path: '/objects', icon: Building2, roles: ['director', 'deputy_director', 'head_manager', 'object_manager', 'tech_director', 'engineer', 'designer', 'supply', 'admin', 'commissioning_engineer', 'service_engineer', 'installation_team'] },
  { title: 'Планы БТИ', path: '/bti-plans', icon: DraftingCompass, roles: ['director', 'deputy_director', 'tech_director', 'designer', 'admin'] },
  { title: 'Справочник', path: '/references', icon: BookOpen, roles: ['admin', 'director'] },
];

interface Props {
  /** When true, render in mobile-overlay mode (full visible w-56, no collapse toggle, X close). */
  mobile?: boolean;
  onCloseMobile?: () => void;
}

export function AppSidebar({ mobile = false, onCloseMobile }: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const { role, clearRole } = useRole();
  const { logout } = useAuth();

  const visibleItems = navItems.filter(item => role && item.roles.includes(role));
  const isCollapsed = mobile ? false : collapsed;

  const handleNavigate = () => {
    if (mobile) onCloseMobile?.();
  };

  return (
    <aside
      className={cn(
        'flex flex-col border-r border-border/60 h-full relative',
        mobile ? 'w-64' : 'transition-all duration-300 sticky top-0 h-screen',
        !mobile && (collapsed ? 'w-16' : 'w-56')
      )}
      style={{
        backgroundImage: 'url("/sidebar-background.jpg")',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {/* Subtle overlay to keep content readable over the image */}
      <div className="absolute inset-0 bg-background/30 pointer-events-none" />
      <div className="relative z-10 flex flex-col h-full">
      {/* Logo */}
      <div className="flex items-center h-14 px-4 border-b border-border/60 gap-2.5">
        {!isCollapsed && (
          <>
            <ShieldCheck size={20} className="text-primary shrink-0" />
            <span className="typo-text font-semibold tracking-tight">R-3 group</span>
          </>
        )}
        {mobile ? (
          <button
            onClick={onCloseMobile}
            className="ml-auto p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-[#778BAB1A] transition-colors"
            aria-label="Закрыть меню"
          >
            <X size={16} />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed(!collapsed)}
            className={cn(
              'p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-[#778BAB1A] transition-colors',
              collapsed ? 'mx-auto' : 'ml-auto'
            )}
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        )}
      </div>

      {/* Role badge */}
      {!isCollapsed && role && (
        <div className="px-4 pt-3 pb-1">
          <span className="text-xs font-medium text-muted-foreground">{ROLE_LABELS[role]}</span>
        </div>
      )}

      {/* Nav */}
      <nav className="flex-1 py-3 px-2 space-y-1 overflow-y-auto scrollbar-thin">
        {visibleItems.map((item) => {
          const active = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path as never}
              onClick={handleNavigate}
              className={cn(
                'flex items-center gap-3 px-3 py-2 rounded-lg transition-colors relative',
                active
                  ? 'bg-[#0C885F1A] text-primary font-medium'
                  : 'text-foreground/80 hover:bg-[#778BAB1A]'
              )}
              style={{ fontSize: '14px' }}
            >
              {active && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-full bg-primary" />
              )}
              <item.icon size={18} />
              {!isCollapsed && <span>{item.title}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="px-2 pb-3 space-y-1">
        <Link
          to="/settings"
          onClick={handleNavigate}
          className={cn(
            'flex items-center gap-3 px-3 py-2 rounded-lg transition-colors relative',
            location.pathname === '/settings'
              ? 'bg-[#0C885F1A] text-primary font-medium'
              : 'text-foreground/80 hover:bg-[#778BAB1A]'
          )}
          style={{ fontSize: '14px' }}
        >
          {location.pathname === '/settings' && (
            <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-full bg-primary" />
          )}
          <Settings size={18} />
          {!isCollapsed && <span>Настройки</span>}
        </Link>
        <button
          onClick={() => { logout(); clearRole(); if (mobile) onCloseMobile?.(); }}
          className="flex items-center gap-3 px-3 py-2 rounded-lg text-foreground/80 hover:text-foreground hover:bg-[#778BAB1A] transition-colors w-full"
          style={{ fontSize: '14px' }}
        >
          <LogOut size={18} />
          {!isCollapsed && <span>Выйти</span>}
        </button>
      </div>
      </div>
    </aside>
  );
}
