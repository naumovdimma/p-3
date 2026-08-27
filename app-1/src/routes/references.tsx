import { createFileRoute } from "@tanstack/react-router";
import References from "@/pages/References";
import { Protected } from "./-guards";
export const Route = createFileRoute("/references")({ component: () => <Protected path="/references"><References /></Protected> });
