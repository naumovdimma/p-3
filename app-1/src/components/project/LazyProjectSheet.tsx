import { lazy, type ComponentProps } from 'react';
import { DeferredPanel } from '@/components/ui/deferred-panel';

// Keep stage editors and document generators out of the board and lead list.
const Sheet = lazy(() => import('./ProjectSheet').then(m => ({ default: m.ProjectSheet })));

export function ProjectSheet(props: ComponentProps<typeof Sheet>) {
  if (!props.project) return null;
  return (
    <DeferredPanel message="Открываем проект…">
      <Sheet {...props} />
    </DeferredPanel>
  );
}
