import { createFileRoute } from "@tanstack/react-router";
import Index from "@/pages/Index";
import { Protected } from "./-guards";
export const Route = createFileRoute("/")({ component: () => <Protected path="/"><Index /></Protected> });
