import { createRootRoute, Outlet } from "@tanstack/react-router";
import { AppProviders } from "@/App";

export const Route = createRootRoute({
  component: () => <AppProviders><Outlet /></AppProviders>,
});
