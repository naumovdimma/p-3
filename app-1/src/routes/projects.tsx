import { createFileRoute } from '@tanstack/react-router';
import Index from '@/pages/Index';
import { Protected } from './-guards';

/** Canonical deep-link alias for the project board. */
export const Route = createFileRoute('/projects')({
  component: () => <Protected path="/"><Index /></Protected>,
});
