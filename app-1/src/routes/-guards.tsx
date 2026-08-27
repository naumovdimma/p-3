import { Navigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { ObjectPassportPortal } from "@/components/objects/ObjectPassportPortal";
import { useAuth } from "@/contexts/AuthContext";
import { useRole, type UserRole } from "@/contexts/RoleContext";

export const ACCESS: Record<string, UserRole[]> = {
  "/": ["director", "deputy_director", "head_manager", "object_manager", "tech_director", "agent"],
  "/tasks": ["director", "deputy_director", "tech_director", "engineer", "designer", "chief_accountant", "accountant", "supply"],
  "/finance": ["director", "deputy_director", "chief_accountant", "accountant"],
  "/leads": ["director", "deputy_director", "head_manager", "agent"],
  "/documents": ["director", "deputy_director", "chief_accountant", "accountant"],
  "/team": ["director", "deputy_director"],
  "/warehouse": ["director", "deputy_director", "supply", "engineer", "designer"],
  "/references": ["director", "deputy_director"],
  "/chat": ["director", "deputy_director", "head_manager", "object_manager", "tech_director", "engineer", "designer", "chief_accountant", "accountant", "supply"],
  "/monthly": ["director", "deputy_director", "head_manager", "object_manager", "tech_director", "engineer", "chief_accountant", "accountant", "admin"],
  "/objects": ["director", "deputy_director", "head_manager", "object_manager", "tech_director", "engineer", "designer", "supply", "admin"],
  "/settings": ["director", "deputy_director", "head_manager", "object_manager", "tech_director", "engineer", "designer", "chief_accountant", "accountant", "supply", "agent"],
};

export function Protected({ path, children }: { path: string; children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const { role } = useRole();

  if (isLoading) return <div className="min-h-screen flex items-center justify-center bg-background"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>;
  if (!isAuthenticated || !role) return <Navigate to="/login" replace />;
  if (role === "agent") return <>{path === "/leads" ? children : <Navigate to="/leads" replace />}</>;
  if (!ACCESS[path]?.includes(role)) return <Navigate to="/settings" replace />;

  return <AppLayout>{children}<ObjectPassportPortal /></AppLayout>;
}

export function Guest({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return null;
  return isAuthenticated ? <Navigate to="/" replace /> : <>{children}</>;
}
