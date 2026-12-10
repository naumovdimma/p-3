import { useEffect, useRef } from "react";
import { arcSweep, textPlacement } from "@/lib/bti-cad";
import type { PlanRedraw } from "@/lib/bti-plan";

export function BtiVectorCanvas({ plan, view, transparent = false }: { plan: PlanRedraw; view: number[]; transparent?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [left, top, width, height] = view;
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (!transparent) {
      context.fillStyle = "white";
      context.fillRect(0, 0, width, height);
    }
    context.translate(-left, -top);
    context.lineWidth = 1.5;
    for (const { points: [first, ...rest], closed, layer } of plan.strokes ?? []) {
      if (!first) continue;
      context.strokeStyle = context.fillStyle = transparent
        ? (layer === "OPENINGS" ? "#2563eb" : "#be123c")
        : "#111827";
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
  }, [plan, transparent, left, top, width, height]);
  return <canvas ref={ref} width={Math.ceil(width * 2)} height={Math.ceil(height * 2)} className="block h-full w-full object-contain" role="img" aria-label="Векторный план" />;
}
