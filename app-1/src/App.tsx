import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { RoleProvider, useRole, UserRole } from "@/contexts/RoleContext";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import Index from "./pages/Index";
import Documents from "./pages/Documents";
import Team from "./pages/Team";
import Warehouse from "./pages/Warehouse";
import Finance from "./pages/Finance";
import Leads from "./pages/Leads";
import References from "./pages/References";
import EngineerBoard from "./pages/EngineerBoard";
import Chat from "./pages/Chat";
import Settings from "./pages/Settings";
import MonthlyServices from "./pages/MonthlyServices";
import Objects from "./pages/Objects";
import { ObjectPassportPortal } from "@/components/objects/ObjectPassportPortal";
import LoginPage from "./pages/Login";
import AgentLeadForm from "./pages/AgentLeadForm";
import NotFound from "./pages/NotFound";
import { useEffect } from "react";
import { taskPatternsApi } from "@/services/task-patterns";
import { startStatusOverrideSync, syncFromServer } from "@/services/task-status-overrides";

const queryClient = new QueryClient();

// Roles that see task board instead of kanban
const TASK_BOARD_ROLES: UserRole[] = ['engineer', 'designer', 'chief_accountant', 'accountant', 'supply'];

// Route access map
const ROUTE_ACCESS: Record<string, UserRole[]> = {
  '/': ['director', 'deputy_director', 'head_manager', 'object_manager', 'tech_director', 'agent'],
  '/tasks': ['director', 'deputy_director', 'tech_director', 'engineer', 'designer', 'chief_accountant', 'accountant', 'supply'],
  '/finance': ['director', 'deputy_director', 'chief_accountant', 'accountant'],
  '/leads': ['director', 'deputy_director', 'head_manager', 'agent'],
  '/documents': ['director', 'deputy_director', 'chief_accountant', 'accountant'],
  '/team': ['director', 'deputy_director'],
  '/warehouse': ['director', 'deputy_director', 'supply', 'engineer', 'designer'],
  '/references': ['director', 'deputy_director'],
  '/chat': ['director', 'deputy_director', 'head_manager', 'object_manager', 'tech_director', 'engineer', 'designer', 'chief_accountant', 'accountant', 'supply'],
  '/monthly': ['director', 'deputy_director', 'head_manager', 'object_manager', 'tech_director', 'engineer', 'chief_accountant', 'accountant', 'admin'],
  '/objects': ['director', 'deputy_director', 'head_manager', 'object_manager', 'tech_director', 'engineer', 'designer', 'supply', 'admin'],
  '/settings': ['director', 'deputy_director', 'head_manager', 'object_manager', 'tech_director', 'engineer', 'designer', 'chief_accountant', 'accountant', 'supply', 'agent'],
};

function AppRoutes() {
  const { role } = useRole();
  const { isAuthenticated, isLoading } = useAuth();

  // Preload task patterns + start centralized status-override sync
  useEffect(() => {
    if (isAuthenticated) {
      taskPatternsApi.loadAll().catch(() => {});
      startStatusOverrideSync();
      void syncFromServer();
    }
  }, [isAuthenticated]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  if (!role) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  // Agents have a dedicated standalone screen — no sidebar/header.
  if (role === 'agent') {
    return (
      <Routes>
        <Route path="*" element={<AgentLeadForm />} />
      </Routes>
    );
  }

  const canAccess = (path: string) => {
    const allowed = ROUTE_ACCESS[path];
    return allowed ? allowed.includes(role) : false;
  };

  const getDefaultRoute = (): string => {
    if (TASK_BOARD_ROLES.includes(role)) return '/tasks';
    if (canAccess('/')) return '/';
    return '/settings';
  };

  const defaultRoute = getDefaultRoute();

  return (
    <AppLayout>
      <Routes>
        {canAccess('/') && <Route path="/" element={<Index />} />}
        {canAccess('/tasks') && <Route path="/tasks" element={<EngineerBoard />} />}
        {canAccess('/finance') && <Route path="/finance" element={<Finance />} />}
        {canAccess('/leads') && <Route path="/leads" element={<Leads />} />}
        {canAccess('/documents') && <Route path="/documents" element={<Documents />} />}
        {canAccess('/team') && <Route path="/team" element={<Team />} />}
        {canAccess('/warehouse') && <Route path="/warehouse" element={<Warehouse />} />}
        {canAccess('/references') && <Route path="/references" element={<References />} />}
        {canAccess('/chat') && <Route path="/chat" element={<Chat />} />}
        {canAccess('/monthly') && <Route path="/monthly" element={<MonthlyServices />} />}
        {canAccess('/objects') && <Route path="/objects" element={<Objects />} />}
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to={defaultRoute} replace />} />
      </Routes>
      <ObjectPassportPortal />
    </AppLayout>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <RoleProvider>
            <AppRoutes />
          </RoleProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;