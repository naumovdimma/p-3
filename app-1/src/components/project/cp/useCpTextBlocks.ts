import { useEffect, useRef, useState } from 'react';
import type { CPTextBlock, Project, SalesStage } from '@/types/project';
import { projectSystemKeys, resolveCpTextBlocks } from '@/lib/cp-text-blocks';

interface Params {
  project: Project;
  open: boolean;
  updateSales: (partial: Partial<SalesStage>) => Promise<void>;
}

/**
 * Тексты итогового КП: гидратация при открытии конструктора, правки в текущем
 * КП и отложенное сохранение, чтобы набор текста не отправлял запрос на каждую
 * букву. Незавершённая правка сохраняется при закрытии окна и при генерации.
 */
export function useCpTextBlocks({ project, open, updateSales }: Params) {
  const [blocks, setBlocks] = useState<CPTextBlock[]>([]);
  const timer = useRef<number | null>(null);
  const pending = useRef<CPTextBlock[] | null>(null);
  const save = useRef(updateSales);
  save.current = updateSales;

  useEffect(() => {
    if (!open) return;
    setBlocks(resolveCpTextBlocks(project.sales.cp_text_blocks, projectSystemKeys(project)));
    // Rehydrate only when the dialog opens or switches project.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, project.id]);

  const flush = () => {
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    void save.current({ cp_text_blocks: next });
  };

  useEffect(() => {
    if (!open) flush();
  }, [open]);

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  const change = (next: CPTextBlock[]) => {
    setBlocks(next);
    pending.current = next;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 600);
  };

  return { textBlocks: blocks, changeTextBlocks: change };
}
