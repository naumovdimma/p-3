import { createFileRoute } from "@tanstack/react-router";
import Documents from "@/pages/Documents";
import { Protected } from "./-guards";
export const Route = createFileRoute("/documents")({ component: () => <Protected path="/documents"><Documents /></Protected> });
