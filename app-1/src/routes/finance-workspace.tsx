import { createFileRoute } from '@tanstack/react-router';
import FinanceWorkspacePage from '@/pages/FinanceWorkspacePage';
import { Protected } from './-guards';

export const Route = createFileRoute('/finance-workspace')({
  component: () => <Protected path="/finance-workspace"><FinanceWorkspacePage /></Protected>,
});
