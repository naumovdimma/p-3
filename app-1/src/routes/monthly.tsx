import { createFileRoute } from "@tanstack/react-router";
import MonthlyServices from "@/pages/MonthlyServices";
import { Protected } from "./-guards";
export const Route = createFileRoute("/monthly")({ component: () => <Protected path="/monthly"><MonthlyServices /></Protected> });
