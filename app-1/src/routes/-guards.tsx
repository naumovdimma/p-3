import { Navigate } from "@tanstack/react-router";
import { lazy, Suspense, type ReactNode } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { ObjectPassportPortal } from "@/components/objects/ObjectPassportPortal";
import { useAuth } from "@/contexts/AuthContext";
import { useRole, type UserRole } from "@/contexts/RoleContext";

const AgentLeadForm = lazy(() => import("@/pages/AgentLeadForm"));

function PageLoading() {
  return <div role="status" aria-label="Загрузка страницы" className="min-h-screen flex items-center justify-center bg-background"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>;
}

export const ACCESS: Record<string, UserRole[]> = {
  "/": ["director", "deputy_director", "head_manager", "object_manager", "tech_director", "agent", "tender_specialist", "admin"],
  "/tasks": ["director", "deputy_director", "tech_director", "engineer", "designer", "chief_accountant", "accountant", "supply", "commissioning_engineer", "service_engineer", "installation_team", "tender_specialist", "admin"],
  "/finance": ["director", "deputy_director", "chief_accountant", "accountant", "admin"],
  "/finance-workspace": ["director", "deputy_director", "chief_accountant", "accountant", "admin"],
  "/leads": ["director", "deputy_director", "head_manager", "agent"],
  "/documents": ["director", "deputy_director", "head_manager", "object_manager", "tech_director", "chief_accountant", "accountant", "admin"],
  "/team": ["director", "deputy_director"],
  "/bti-plans": ["director", "deputy_director", "tech_director", "designer", "admin"],
  "/warehouse": ["director", "deputy_director", "supply", "engineer", "designer"],
  "/references": ["admin", "director"],
  "/chat": ["director", "deputy_director", "head_manager", "object_manager", "tech_director", "engineer", "designer", "chief_accountant", "accountant", "supply", "tender_specialist", "commissioning_engineer", "service_engineer", "installation_team"],
  "/monthly": ["director", "deputy_director", "head_manager", "object_manager", "tech_director", "engineer", "chief_accountant", "accountant", "admin", "service_engineer"],
  "/objects": ["director", "deputy_director", "head_manager", "object_manager", "tech_director", "engineer", "designer", "supply", "admin", "commissioning_engineer", "service_engineer", "installation_team"],
  "/settings": ["director", "deputy_director", "head_manager", "object_manager", "tech_director", "engineer", "designer", "chief_accountant", "accountant", "supply", "agent", "tender_specialist", "commissioning_engineer", "service_engineer", "installation_team"],
};

const TASK_BOARD_ROLES: UserRole[] = [
  "engineer", "designer", "chief_accountant", "accountant", "supply",
  "commissioning_engineer", "service_engineer", "installation_team",
];

export function Protected({ path, children }: { path: string; children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const { role } = useRole();

  if (isLoading) return <PageLoading />;
  if (!isAuthenticated || !role) return <Navigate to="/login" replace />;
  if (role === "agent") return <Suspense fallback={<PageLoading />}><AgentLeadForm /></Suspense>;
  if (!ACCESS[path]?.includes(role)) {
    const defaultRoute = TASK_BOARD_ROLES.includes(role)
      ? "/tasks"
      : ACCESS["/"]?.includes(role) ? "/" : "/settings";
    return <Navigate to={defaultRoute} replace />;
  }

  return <AppLayout>{children}<ObjectPassportPortal /></AppLayout>;
}

export function Guest({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const { role } = useRole();
  if (isLoading) return null;
  return isAuthenticated && role ? <Navigate to="/" replace /> : <>{children}</>;
}
