import { createFileRoute } from "@tanstack/react-router";
import Warehouse from "@/pages/Warehouse";
import { Protected } from "./-guards";
export const Route = createFileRoute("/warehouse")({ component: () => <Protected path="/warehouse"><Warehouse /></Protected> });
