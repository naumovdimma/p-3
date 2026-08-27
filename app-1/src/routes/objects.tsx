import { createFileRoute } from "@tanstack/react-router";
import Objects from "@/pages/Objects";
import { Protected } from "./-guards";
export const Route = createFileRoute("/objects")({ component: () => <Protected path="/objects"><Objects /></Protected> });
