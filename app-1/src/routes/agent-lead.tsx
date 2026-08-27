import { createFileRoute } from "@tanstack/react-router";
import AgentLeadForm from "@/pages/AgentLeadForm";
import { Protected } from "./-guards";
export const Route = createFileRoute("/agent-lead")({ component: () => <Protected path="/leads"><AgentLeadForm /></Protected> });
