import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';

export type UserRole =
  | 'director'
  | 'deputy_director'
  | 'chief_accountant'
  | 'accountant'
  | 'tech_director'
  | 'engineer'
  | 'head_manager'
  | 'object_manager'
  | 'designer'
  | 'supply'
  | 'tender_specialist'
  | 'commissioning_engineer'
  | 'service_engineer'
  | 'installation_team'
  | 'admin'
  | 'agent';

export const ROLE_LABELS: Record<UserRole, string> = {
  director: 'Директор',
  deputy_director: 'Зам директора',
  chief_accountant: 'Главный бухгалтер',
  accountant: 'Помощник бухгалтера',
  tech_director: 'Технический директор',
  engineer: 'Инженер',
  head_manager: 'Главный менеджер',
  object_manager: 'Менеджер объекта',
  designer: 'Проектировщик',
  supply: 'Снабжение и склад',
  tender_specialist: 'Тендерный специалист',
  commissioning_engineer: 'Инженер ПНР',
  service_engineer: 'Сервисная служба',
  installation_team: 'Монтажная бригада',
  admin: 'Администратор',
  agent: 'Агент',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  director: 'Полный доступ, тегирование в любой задаче',
  deputy_director: 'Администрирование и аукционы',
  chief_accountant: 'Финансы, закрывающие документы',
  accountant: 'Первичная документация',
  tech_director: 'Контроль инженеров, назначение, аналитика',
  engineer: 'Работа на объектах, задачи',
  head_manager: 'Лиды, КП, доведение до заключения',
  object_manager: 'Ведение договора, общение с заказчиком',
  designer: 'Проектирование, сметы, ИД',
  supply: 'Закупки, склад, контроль наличия',
  tender_specialist: 'Торги, ЕИС, банковские гарантии, НМЦК',
  commissioning_engineer: 'Пусконаладка, сдача 112, ПНР',
  service_engineer: 'Гарантийные обращения, ТО, сервисные выезды',
  installation_team: 'Монтаж на объекте, чек-листы, фотоотчёты',
  admin: 'Системное администрирование',
  agent: 'Продажи, только лиды',
};


interface RoleContextType {
  role: UserRole | null;
  setRole: (role: UserRole) => void;
  clearRole: () => void;
}

const RoleContext = createContext<RoleContextType | undefined>(undefined);

export function RoleProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const [role, setRoleState] = useState<UserRole | null>(() => {
    return (localStorage.getItem('app_role') as UserRole) || null;
  });

  useEffect(() => {
    if (!isAuthenticated) {
      setRoleState(null);
      return;
    }

    if (user?.role) {
      localStorage.setItem('app_role', user.role);
      setRoleState(user.role as UserRole);
    }
  }, [isAuthenticated, user?.role]);

  const setRole = (r: UserRole) => {
    localStorage.setItem('app_role', r);
    setRoleState(r);
  };

  const clearRole = () => {
    localStorage.removeItem('app_role');
    setRoleState(null);
  };

  return (
    <RoleContext.Provider value={{ role, setRole, clearRole }}>
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error('useRole must be used within RoleProvider');
  return ctx;
}
