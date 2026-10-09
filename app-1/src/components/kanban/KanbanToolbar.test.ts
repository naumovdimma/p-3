import { describe, expect, it } from 'vitest';
import type { Project } from '@/types/project';
import { applyFilters, emptyFilters } from './KanbanToolbar';

function projectWithCooperation(value?: 'possible' | 'no'): Project {
  return {
    aftercare: value ? { closure: { future_cooperation: value } } : {},
  } as unknown as Project;
}

describe('Kanban closure filters', () => {
  it('shows only projects marked for later contact', () => {
    const filters = { ...emptyFilters, closureStatus: ['follow_up'] as ('follow_up' | 'archive')[] };
    const followUp = projectWithCooperation('possible');
    const archive = projectWithCooperation('no');
    const active = projectWithCooperation();

    expect(applyFilters([followUp, archive, active], filters)).toEqual([followUp]);
  });

  it('shows only archived projects when no further contact is wanted', () => {
    const filters = { ...emptyFilters, closureStatus: ['archive'] as ('follow_up' | 'archive')[] };
    const followUp = projectWithCooperation('possible');
    const archive = projectWithCooperation('no');

    expect(applyFilters([followUp, archive], filters)).toEqual([archive]);
  });
});
