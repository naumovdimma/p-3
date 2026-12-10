import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  requestJunctionReview,
  type JunctionReview,
} from "@/lib/bti-draft-client";
import { reviewCrops } from "@/lib/bti-review-crops";
import type { PlanRedraw } from "@/lib/bti-plan";
import type { WallConcern } from "@/lib/bti-wall-geometry";

const labels = {
  join: "Возможно, стены нужно соединить",
  leave_gap: "Возможно, разрыв нужно оставить",
  unclear: "По скану неясно",
};

export function BtiJunctionReview({
  src,
  redraw,
  concerns,
}: {
  src: string;
  redraw: PlanRedraw;
  concerns: WallConcern[];
}) {
  const request = useRef<AbortController>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reviews, setReviews] = useState<JunctionReview[]>([]);
  useEffect(() => () => request.current?.abort(), []);

  async function review() {
    if (busy || !concerns.length) return;
    const abort = new AbortController();
    request.current = abort;
    setBusy(true);
    setError("");
    try {
      const items = await reviewCrops(src, redraw, concerns);
      const result = await requestJunctionReview(
        { kind: "review", items },
        abort.signal,
      );
      if (!abort.signal.aborted) setReviews(result);
    } catch {
      if (!abort.signal.aborted)
        setError(
          "Не удалось перепроверить участки. Черновик сохранён; попробуйте ещё раз.",
        );
    } finally {
      if (!abort.signal.aborted) setBusy(false);
    }
  }

  return (
    <div className="space-y-2 border-t pt-3">
      <Button
        variant="outline"
        className="w-full"
        disabled={busy}
        onClick={review}
      >
        {busy ? "Проверяю фрагменты…" : "Перепроверить первые 3 участка"}
      </Button>
      <p className="text-xs text-muted-foreground">
        Агент сравнит фрагменты скана с черновиком. Проверка может расходовать
        кредиты; результат — подсказка, не исправление DXF.
      </p>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {reviews.length > 0 && (
        <ol
          className="space-y-2 text-xs"
          aria-label="Результаты повторной проверки"
        >
          {reviews.map(({ number, decision, reason }) => (
            <li key={number} className="rounded-md bg-muted p-2">
              <strong>
                Участок {number}: {labels[decision]}
              </strong>
              <p className="mt-1">{reason}</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
