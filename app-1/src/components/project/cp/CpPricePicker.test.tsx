import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CpPricePicker } from '@/components/project/cp/CpPricePicker';

const noop = vi.fn();

function renderPicker(activeCategory: string, sectionTitles: Record<string, string> = {}) {
  render(
    <CpPricePicker
      catalog={[]}
      state="ready"
      activeCategory={activeCategory}
      onCategoryChange={noop}
      search=""
      onSearchChange={noop}
      scopes={[{ id: 'site-1', label: 'Москва' }]}
      scopeId="site-1"
      onScopeChange={noop}
      sectionTitles={sectionTitles}
      selectedPriceIds={new Set()}
      onToggle={noop}
      formatPrice={(value) => `${value} ₽`}
    />,
  );
}

describe('CpPricePicker block hint', () => {
  it('shows a single choice and derives the block from the category', () => {
    renderPicker('price-channels');

    expect(screen.getAllByRole('combobox')).toHaveLength(1);
    expect(screen.getByText(/Позиции попадут в блок «Организация каналов связи»/)).toBeInTheDocument();
  });

  it('uses the renamed block title of the current proposal', () => {
    renderPicker('price-integration', { rso: 'Сопряжение с РСО' });

    expect(screen.getByText(/Позиции попадут в блок «Сопряжение с РСО»/)).toBeInTheDocument();
  });

  it('explains per-position blocks when all categories are shown', () => {
    renderPicker('all');

    expect(screen.getByText(/Блок каждой позиции определится по категории прайса/)).toBeInTheDocument();
  });
});
