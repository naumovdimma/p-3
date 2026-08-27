import { createFileRoute } from "@tanstack/react-router";
import Leads from "@/pages/Leads";
import { Protected } from "./-guards";
export const Route = createFileRoute("/leads")({ component: () => <Protected path="/leads"><Leads /></Protected> });
