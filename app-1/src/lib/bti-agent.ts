import { wallStrokes, type PlanDraft, type PlanRedraw, type Wall } from "@/lib/bti-plan";
import { cleanDraft } from "@/lib/bti-draft-cleanup";
import { makeCadPlan } from "@/lib/bti-cad";
import { requestDraft, resumeDraft } from "@/lib/bti-draft-client";

function jpeg(canvas: HTMLCanvasElement) {
  for (const quality of [0.83, 0.66, 0.48, 0.32, 0.18, 0.08]) {
    const data = canvas.toDataURL("image/jpeg", quality);
    if (data.length <= 410000) return data;
  }
  throw new Error("Лист слишком детализирован для отправки. Попробуйте загрузить скан с меньшим разрешением.");
}

function drawCandidates(scan: HTMLCanvasElement, walls: Wall[]) {
  const overlay = document.createElement("canvas");
  overlay.width = scan.width;
  overlay.height = scan.height;
  const context = overlay.getContext("2d")!;
  context.drawImage(scan, 0, 0);
  context.lineWidth = 1;
  context.font = "14px sans-serif";
  context.strokeStyle = "#0e749060";
  context.fillStyle = "#0e7490";
  for (let x = 200; x < overlay.width; x += 200) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, overlay.height);
    context.stroke();
    context.fillText(String(x), x + 3, 18);
  }
  for (let y = 200; y < overlay.height; y += 200) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(overlay.width, y);
    context.stroke();
    context.fillText(String(y), 3, y - 3);
  }
  for (const wall of walls) {
    for (const stroke of wallStrokes(wall)) {
      const [first, ...rest] = stroke.points;
      context.beginPath();
      context.moveTo(first.x, first.y);
      for (const p of rest) context.lineTo(p.x, p.y);
      if (stroke.closed) context.closePath();
      context.strokeStyle = stroke.layer === "WALLS" ? "#08796e" : "#2563eb";
      context.lineWidth = 2;
      context.stroke();
    }
  }
  context.font = "bold 15px sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  walls.forEach(({ from, to }, index) => {
    const x = (from.x + to.x) / 2;
    const y = (from.y + to.y) / 2;
    const label = String(index + 1);
    const width = context.measureText(label).width + 4;
    context.fillStyle = "#ffffffe0";
    context.fillRect(x - width / 2, y - 9, width, 18);
    context.fillStyle = "#9d174d";
    context.fillText(label, x, y);
  });
  return overlay;
}

export type AgentDraft = { draft: PlanDraft; redraw: PlanRedraw };

export async function makeAgentDraft(
  scan: HTMLCanvasElement, walls: Wall[], signal: AbortSignal,
  options: { jobId?: string; onJob?: (id: string) => void | Promise<void> } = {},
): Promise<AgentDraft> {
  const draft = options.jobId ? await resumeDraft(options.jobId, { signal }) : await requestDraft({
    width: scan.width,
    height: scan.height,
    scan: jpeg(scan),
    overlay: jpeg(drawCandidates(scan, walls)),
    walls: walls.map(({ from, to, thickness, openings }) => ({ from, to, thickness, openings })),
  }, { signal, onJob: options.onJob });
  const pixels = scan.getContext("2d")?.getImageData(0, 0, scan.width, scan.height);
  const cleaned = pixels ? cleanDraft(pixels, draft) : draft;
  return { draft: cleaned, redraw: makeCadPlan(cleaned) };
}
