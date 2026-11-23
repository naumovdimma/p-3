import { describe, expect, it } from 'vitest';
import type { Lead } from '@/types/lead';
import { leadConversionPlan, leadWorkDirections } from './lead-conversion';

const baseLead: Pick<Lead, 'status' | 'work_directions' | 'needs_survey'> = {
  status: 'cp_issued',
  work_directions: ['sps', 'soue', 'rspi'],
  needs_survey: false,
};

describe('leadConversionPlan', () => {
  it('переносит направления работ в системы площадки без дублей', () => {
    const plan = leadConversionPlan({
      ...baseLead,
      work_directions: ['sps', 'soue', 'sps', 'rspi'],
    });

    expect(plan.systems).toEqual(['fire', 'soue', 'rspi']);
    expect(plan.column).toBe('cp_approval');
    expect(plan.columnLabel).toBe('Выставление КП');
  });

  it('ставит проект на этап, соответствующий статусу лида', () => {
    expect(leadConversionPlan({ ...baseLead, status: 'new' }).columnLabel).toBe('Заявка');
    expect(leadConversionPlan({ ...baseLead, status: 'called' }).columnLabel).toBe('Заявка');
    expect(leadConversionPlan({ ...baseLead, status: 'survey_scheduled' }).columnLabel).toBe('Заполнение анкеты');
    expect(leadConversionPlan({ ...baseLead, status: 'survey_done' }).columnLabel).toBe('Заполнение анкеты');
    expect(leadConversionPlan({ ...baseLead, status: 'cp_issued' }).columnLabel).toBe('Выставление КП');
  });

  it('не превращает ТО и «другое» в инженерные системы', () => {
    const plan = leadConversionPlan({
      ...baseLead,
      work_directions: ['rspi', 'maintenance', 'other'],
    });

    expect(plan.systems).toEqual(['rspi']);
    expect(plan.serviceDirections).toEqual(['maintenance', 'other']);
  });

  it('поддерживает старую запись, где сохранено одно направление', () => {
    expect(leadWorkDirections({ work_direction: 'oso_rso' })).toEqual(['oso_rso']);
    expect(leadConversionPlan({ ...baseLead, work_directions: [], work_direction: 'oso_rso' }).systems)
      .toEqual(['apu']);
  });

  it('не подставляет системы, если направления не выбраны', () => {
    const plan = leadConversionPlan({ ...baseLead, work_directions: [], work_direction: undefined });

    expect(plan.systems).toEqual([]);
    expect(plan.serviceDirections).toEqual([]);
    expect(plan.needsSurvey).toBe(false);
  });

  it('для неизвестного статуса оставляет проект на этапе «Заявка»', () => {
    const plan = leadConversionPlan({ ...baseLead, status: 'unknown' as never });
    expect(plan.column).toBe('incoming');
  });
});
