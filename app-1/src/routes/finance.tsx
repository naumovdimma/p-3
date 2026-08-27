import { createFileRoute } from "@tanstack/react-router";
import Finance from "@/pages/Finance";
import { Protected } from "./-guards";
export const Route = createFileRoute("/finance")({ component: () => <Protected path="/finance"><Finance /></Protected> });
