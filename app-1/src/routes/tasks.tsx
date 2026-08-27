import { createFileRoute } from "@tanstack/react-router";
import EngineerBoard from "@/pages/EngineerBoard";
import { Protected } from "./-guards";
export const Route = createFileRoute("/tasks")({ component: () => <Protected path="/tasks"><EngineerBoard /></Protected> });
