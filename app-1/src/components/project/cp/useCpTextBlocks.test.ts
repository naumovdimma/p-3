import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '@/types/project';
import { defaultCpTextBlocks } from '@/lib/cp-text-blocks';
import { useCpTextBlocks } from './useCpTextBlocks';

const project = {
  id: 1,
  sites: [],
  sales: {},
} as unknown as Project;

describe('useCpTextBlocks', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts from the typical phrases and saves edits after a pause', () => {
    const updateSales = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useCpTextBlocks({ project, open: true, updateSales }));

    expect(result.current.textBlocks).toHaveLength(defaultCpTextBlocks([]).length);

    const next = result.current.textBlocks.map((block) => (
      block.id === 'intro-main' ? { ...block, text: 'Свой текст' } : block
    ));
    act(() => result.current.changeTextBlocks(next));
    act(() => vi.advanceTimersByTime(600));

    expect(updateSales).toHaveBeenCalledTimes(1);
    expect(updateSales).toHaveBeenCalledWith({ cp_text_blocks: next });
  });

  it('flushes a pending edit when the dialog closes', () => {
    const updateSales = vi.fn().mockResolvedValue(undefined);
    const { result, rerender } = renderHook(
      ({ open }: { open: boolean }) => useCpTextBlocks({ project, open, updateSales }),
      { initialProps: { open: true } },
    );

    const next = result.current.textBlocks.map((block) => (
      block.id === 'note-validity' ? { ...block, enabled: false } : block
    ));
    act(() => result.current.changeTextBlocks(next));
    rerender({ open: false });

    expect(updateSales).toHaveBeenCalledWith({ cp_text_blocks: next });
  });
});
