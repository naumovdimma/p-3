import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { Project } from '@/types/project';
import { ProjectSheet } from './LazyProjectSheet';

const load = vi.hoisted(() => vi.fn());
vi.mock('./ProjectSheet', () => {
  load();
  return {
    ProjectSheet: ({ project, onOpenChange }: { project: Project; onOpenChange: (open: boolean) => void }) =>
      <button onClick={() => onOpenChange(false)}>{project.id}</button>,
  };
});

it('loads the editor only on project selection and forwards the close action', async () => {
  const onOpenChange = vi.fn();
  const { rerender } = render(<ProjectSheet project={null} open={false} onOpenChange={onOpenChange} />);
  expect(load).not.toHaveBeenCalled();
  const project = { id: 'preview-42' } as Project;
  rerender(<ProjectSheet project={project} open onOpenChange={onOpenChange} />);
  fireEvent.click(await screen.findByRole('button', { name: project.id }));
  expect(load).toHaveBeenCalledTimes(1);
  expect(onOpenChange).toHaveBeenCalledWith(false);
});
