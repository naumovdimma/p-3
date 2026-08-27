import { createFileRoute } from "@tanstack/react-router";
import LoginPage from "@/pages/Login";
import { Guest } from "./-guards";
export const Route = createFileRoute("/login")({ component: () => <Guest><LoginPage /></Guest> });
