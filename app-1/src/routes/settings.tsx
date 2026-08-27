import { createFileRoute } from "@tanstack/react-router";
import Settings from "@/pages/Settings";
import { Protected } from "./-guards";
export const Route = createFileRoute("/settings")({ component: () => <Protected path="/settings"><Settings /></Protected> });
