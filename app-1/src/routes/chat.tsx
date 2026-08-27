import { createFileRoute } from "@tanstack/react-router";
import Chat from "@/pages/Chat";
import { Protected } from "./-guards";
export const Route = createFileRoute("/chat")({ component: () => <Protected path="/chat"><Chat /></Protected> });
