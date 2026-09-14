import { useState, type Dispatch, type DragEvent, type SetStateAction } from 'react';
import { toast } from 'sonner';
import { moveItem } from '@/lib/reorder';
import { isBuiltinPattern, taskPatternsApi, type TaskPattern } from '@/services/task-patterns';

interface UseTaskPatternReorderOptions {
  patterns: TaskPattern[];
  setPatterns: Dispatch<SetStateAction<TaskPattern[]>>;
  activeStage: string | 'all';
  stageMatches: (pattern: TaskPattern, stage: string) => boolean;
  getPatterns: () => TaskPattern[];
}

/**
 * Native drag-and-drop ordering for the two task-pattern reference screens.
 * Built-in rows are deliberately excluded from both the drag source and target.
 */
export function useTaskPatternReorder({
  patterns,
  setPatterns,
  activeStage,
  stageMatches,
  getPatterns,
}: UseTaskPatternReorderOptions) {
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);
  const [reordering, setReordering] = useState(false);
  const isStageSelected = activeStage !== 'all';

  const clearDragState = () => {
    setDraggingId(null);
    setDragOverId(null);
  };

  const persistReorderedPatterns = async (
    previous: TaskPattern[],
    optimistic: TaskPattern[],
    changed: TaskPattern[],
  ) => {
    setPatterns(optimistic);
    setReordering(true);
    const applied: { id: number; sort_order: number }[] = [];
    try {
      for (const pattern of changed) {
        const before = previous.find(item => item.id === pattern.id);
        if (!before || before.sort_order === pattern.sort_order) continue;
        await taskPatternsApi.update(pattern.id, { sort_order: pattern.sort_order });
        applied.push({ id: pattern.id, sort_order: before.sort_order });
      }
      setPatterns(getPatterns());
      toast.success('Порядок задач сохранён');
    } catch {
      // Restore already-written rows as well as the optimistic view so a partial
      // PATCH response cannot leave the list in a mixed order.
      for (const update of applied.reverse()) {
        try {
          await taskPatternsApi.update(update.id, { sort_order: update.sort_order });
        } catch {
          // Keep the visible rollback even if a compensating request fails.
        }
      }
      setPatterns(previous);
      toast.error('Не удалось сохранить порядок — изменения отменены');
    } finally {
      setReordering(false);
    }
  };

  const reorderWithinStage = (sourceId: number, targetId: number) => {
    if (!isStageSelected || sourceId === targetId || reordering) return;

    const stageRows = patterns.filter(pattern => stageMatches(pattern, activeStage));
    const editableRows = stageRows.filter(pattern => !isBuiltinPattern(pattern));
    const sourceIndex = editableRows.findIndex(pattern => pattern.id === sourceId);
    const targetIndex = editableRows.findIndex(pattern => pattern.id === targetId);
    if (sourceIndex < 0 || targetIndex < 0) return;

    const movedEditableRows = moveItem(editableRows, sourceIndex, targetIndex);
    // Keep the existing user-row slots so a reorder does not move the locked
    // system rows or change the user's chosen position relative to them.
    const editableSlots = editableRows.map((pattern, index) => pattern.sort_order ?? index);
    let editableIndex = 0;
    const nextStageRows = stageRows.map(pattern => {
      if (isBuiltinPattern(pattern)) return pattern;
      const moved = movedEditableRows[editableIndex];
      const next = { ...moved, sort_order: editableSlots[editableIndex] };
      editableIndex += 1;
      return next;
    });

    let stageIndex = 0;
    const nextPatterns = patterns.map(pattern => (
      stageMatches(pattern, activeStage) ? nextStageRows[stageIndex++] : pattern
    ));
    const optimistic = [...nextPatterns].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    const changed = nextStageRows.filter(pattern => !isBuiltinPattern(pattern));
    void persistReorderedPatterns(patterns, optimistic, changed);
  };

  const handleDragStart = (event: DragEvent<HTMLButtonElement>, pattern: TaskPattern) => {
    if (!isStageSelected || isBuiltinPattern(pattern) || reordering) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(pattern.id));
    setDraggingId(pattern.id);
  };

  const handleDragOver = (event: DragEvent<HTMLTableRowElement>, pattern: TaskPattern) => {
    if (draggingId == null || draggingId === pattern.id || !isStageSelected || isBuiltinPattern(pattern) || reordering) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDragOverId(pattern.id);
  };

  const handleDrop = (event: DragEvent<HTMLTableRowElement>, pattern: TaskPattern) => {
    event.preventDefault();
    const sourceId = draggingId;
    clearDragState();
    if (sourceId != null && !isBuiltinPattern(pattern)) reorderWithinStage(sourceId, pattern.id);
  };

  return {
    draggingId,
    dragOverId,
    reordering,
    isStageSelected,
    clearDragState,
    handleDragStart,
    handleDragOver,
    handleDrop,
  };
}
