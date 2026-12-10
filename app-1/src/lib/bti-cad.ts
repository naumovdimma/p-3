import { type PlanDraft, type PlanRedraw, type PlanText, type Point } from "./bti-plan";
import { joinedWallStrokes } from "./bti-wall-geometry";

export type CadDetail =
  | { type: "line"; from: Point; to: Point; layer: "DETAILS" | "OPENINGS"; dash: { ink: number; gap: number } | null }
  | { type: "arc"; center: Point; radius: number; startAngle: number; endAngle: number; layer: "DETAILS" | "OPENINGS" | "WALLS" }
  | { type: "circle"; center: Point; radius: number; layer: "DETAILS" | "COLUMNS" };

export const normalizeAngle = (angle: number) => ((angle % 360) + 360) % 360;
export const arcSweep = ({ startAngle, endAngle }: Extract<CadDetail, { type: "arc" }>) => normalizeAngle(endAngle - startAngle);

export function textPlacement(text: PlanText) {
  const vertical = text.rotation === 90;
  return {
    x: vertical ? text.x + text.width : text.x,
    y: text.y + text.height * (vertical ? 1 : 0.8),
    size: Math.max(0.5, (vertical ? text.width : text.height) * 0.7),
  };
}

export function makeCadPlan(draft: PlanDraft): PlanRedraw {
  const { drawing } = draft;
  const inDrawing = ({ x, y }: Point) => !drawing || (
    x >= drawing.x - 12 && x <= drawing.x + drawing.width + 12
    && y >= drawing.y - 12 && y <= drawing.y + drawing.height + 12
  );
  return {
    lines: [],
    strokes: joinedWallStrokes(draft.walls),
    texts: (draft.texts ?? []).filter(({ x, y, width, height }) => inDrawing({ x: x + width / 2, y: y + height / 2 })),
    details: (draft.details ?? []).filter((detail) => detail.type === "line"
      ? inDrawing(detail.from) && inDrawing(detail.to)
      : inDrawing(detail.center)),
  };
}
