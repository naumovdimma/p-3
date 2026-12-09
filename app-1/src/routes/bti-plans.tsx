import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";
import { Protected } from "./-guards";

const BtiPlans = lazyRouteComponent(() => import("@/pages/BtiPlansPage"));

export const Route = createFileRoute("/bti-plans")({
  component: () => <Protected path="/bti-plans"><BtiPlans /></Protected>,
});
