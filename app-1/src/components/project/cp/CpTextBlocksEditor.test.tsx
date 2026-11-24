import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CpTextBlocksEditor } from '@/components/project/cp/CpTextBlocksEditor';
import { defaultCpTextBlocks } from '@/lib/cp-text-blocks';
import type { CPTextBlock } from '@/types/project';

const renderEditor = (blocks: CPTextBlock[], systems: ('rspi' | 'soue')[] = []) => {
  const onChange = vi.fn();
  render(<CpTextBlocksEditor blocks={blocks} systems={systems} onChange={onChange} />);
  return onChange;
};

describe('CpTextBlocksEditor', () => {
  it('turns a typical phrase off without deleting it', () => {
    const onChange = renderEditor(defaultCpTextBlocks([]));
    fireEvent.click(screen.getByLabelText(/Включить фразу «При выполнении работ/));

    const next = onChange.mock.calls[0][0] as CPTextBlock[];
    expect(next.find((block) => block.id === 'note-rso-contract')?.enabled).toBe(false);
  });

  it('edits the text of a phrase in place', () => {
    const onChange = renderEditor(defaultCpTextBlocks([]));
    const [, intro] = screen.getAllByLabelText('Текст фразы');
    fireEvent.change(intro, { target: { value: 'Свой вводный абзац' } });

    const next = onChange.mock.calls[0][0] as CPTextBlock[];
    expect(next.find((block) => block.id === 'intro-main')?.text).toBe('Свой вводный абзац');
  });

  it('adds a custom note', () => {
    const onChange = renderEditor(defaultCpTextBlocks([]));
    fireEvent.click(screen.getByRole('button', { name: 'Добавить примечание' }));

    const added = onChange.mock.calls[0][0] as CPTextBlock[];
    const custom = added.find((block) => block.custom && block.kind === 'note');
    expect(custom).toBeDefined();
  });

  it('removes a custom phrase', () => {
    const blocks = defaultCpTextBlocks([]);
    const custom: CPTextBlock = {
      id: 'custom-note',
      kind: 'note',
      text: 'Своё примечание',
      enabled: true,
      custom: true,
    };
    const onChange = renderEditor([...blocks, custom]);
    fireEvent.click(screen.getByLabelText('Удалить фразу'));

    const removed = onChange.mock.calls[0][0] as CPTextBlock[];
    expect(removed.some((block) => block.id === 'custom-note')).toBe(false);
  });

  it('shows the systems that drive the phrase set', () => {
    renderEditor(defaultCpTextBlocks(['rspi', 'soue']), ['rspi', 'soue']);
    expect(screen.getByText(/Состав фраз зависит от выбранных систем: РСПИ, СОУЭ/)).toBeInTheDocument();
  });
});
