import { useEffect, useRef } from "react";
import { arcSweep, textPlacement } from "@/lib/bti-cad";
import type { PlanRedraw } from "@/lib/bti-plan";
import type { WallConcern } from "@/lib/bti-wall-geometry";

export function BtiVectorCanvas({ plan, view, concerns }: { plan: PlanRedraw; view: number[]; concerns: WallConcern[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [left, top, width, height] = view;
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    context.fillStyle = "white";
    context.fillRect(0, 0, width, height);
    context.translate(-left, -top);
    context.strokeStyle = context.fillStyle = "#111827";
    context.lineWidth = 1.5;
    for (const { points: [first, ...rest], closed } of plan.strokes ?? []) {
      if (!first) continue;
      context.beginPath();
      context.moveTo(first.x, first.y);
      for (const point of rest) context.lineTo(point.x, point.y);
      if (closed) context.closePath();
      context.stroke();
    }
    for (const detail of plan.details ?? []) {
      context.beginPath();
      if (detail.type === "line") {
        context.setLineDash(detail.dash ? [detail.dash.ink, detail.dash.gap] : []);
        context.moveTo(detail.from.x, detail.from.y);
        context.lineTo(detail.to.x, detail.to.y);
      } else {
        const radians = Math.PI / 180;
        const start = detail.type === "arc" ? detail.startAngle * radians : 0;
        const sweep = detail.type === "arc" ? arcSweep(detail) * radians : 2 * Math.PI;
        context.arc(detail.center.x, detail.center.y, detail.radius, start, start + sweep);
      }
      context.stroke();
      context.setLineDash([]);
    }
    for (const text of plan.texts) {
      const { x, y, size } = textPlacement(text);
      context.save();
      context.translate(x, y);
      if (text.rotation === 90) context.rotate(-Math.PI / 2);
      context.font = `${size}px Arial, sans-serif`;
      context.fillText(text.value, 0, 0);
      context.restore();
    }
    concerns.forEach(({ point }, index) => {
      context.beginPath();
      const radius = Math.max(8, width / 110);
      context.arc(point.x, point.y, radius, 0, 2 * Math.PI);
      context.strokeStyle = "#e65b00";
      context.lineWidth = Math.max(2, width / 500);
      context.stroke();
      if (index < 3) {
        context.fillStyle = "#a23f00";
        context.font = `bold ${Math.max(10, width / 100)}px Arial, sans-serif`;
        context.fillText(String(index + 1), point.x + radius, point.y - radius);
      }
    });
  }, [plan, concerns, left, top, width, height]);
  return <canvas ref={ref} width={Math.ceil(width * 2)} height={Math.ceil(height * 2)} className="block h-full w-full object-contain" role="img" aria-label="Векторный план" />;
}
