import type { PlanRedraw } from "./bti-plan";
import type { WallConcern } from "./bti-wall-geometry";

function jpeg(canvas: HTMLCanvasElement) {
  for (const quality of [0.82, 0.65, 0.45, 0.25, 0.1]) {
    const image = canvas.toDataURL("image/jpeg", quality);
    if (image.length <= 130000) return image;
  }
  throw new Error("Фрагмент слишком детализирован для проверки.");
}

/** The source and annotated image share coordinates and centre on the concern. */
export async function reviewCrops(
  src: string,
  redraw: PlanRedraw,
  concerns: WallConcern[],
) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return concerns.slice(0, 3).map(({ point, kind }) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 360;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Не удалось подготовить фрагмент.");
    context.fillStyle = "white";
    context.fillRect(0, 0, 360, 360);
    context.drawImage(image, 180 - point.x, 180 - point.y);
    const scan = jpeg(canvas);
    context.save();
    context.translate(180 - point.x, 180 - point.y);
    context.strokeStyle = "#00a5d4";
    context.lineWidth = 2;
    for (const { points, closed } of redraw.strokes ?? []) {
      if (!points.length) continue;
      context.beginPath();
      context.moveTo(points[0].x, points[0].y);
      for (const p of points.slice(1)) context.lineTo(p.x, p.y);
      if (closed) context.closePath();
      context.stroke();
    }
    context.restore();
    return { kind, scan, overlay: jpeg(canvas) };
  });
}
