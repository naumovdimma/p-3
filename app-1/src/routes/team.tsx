import { createFileRoute } from "@tanstack/react-router";
import Team from "@/pages/Team";
import { Protected } from "./-guards";
export const Route = createFileRoute("/team")({ component: () => <Protected path="/team"><Team /></Protected> });
