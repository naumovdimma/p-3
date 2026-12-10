import { wallStrokes, type PlanDraft, type PlanRedraw, type Wall } from "@/lib/bti-plan";
import { getBackendApiBaseUrl } from "@/services/backend-url";
import { cleanDraft } from "@/lib/bti-draft-cleanup";
import { redrawScan } from "@/lib/bti-redraw";

type DraftStatus = { status?: string; draft?: PlanDraft; code?: number; message?: string };
type DraftJob = { id?: string };

const POLL_INTERVAL = 2000;
const POLL_LIMIT = 150;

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

function headers() {
  const value: Record<string, string> = { Accept: 'application/json' };
  const token = localStorage.getItem('auth_token');
  if (token) value.Authorization = `Bearer ${token}`;
  return value;
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    function abort() {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    }
    signal.addEventListener('abort', abort, { once: true });
  });
}

async function requestDraft(body: unknown, signal: AbortSignal): Promise<PlanDraft> {
  const base = `${getBackendApiBaseUrl()}/bti-draft`;
  const created = await fetch(base, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { ...headers(), 'Content-Type': 'application/json' },
    signal,
  });
  if (!created.ok) {
    const text = await created.text().catch(() => '');
    throw new Error(`API ${created.status}: ${text}`);
  }
  const job = (await created.json().catch(() => ({}))) as DraftJob;
  if (!job.id) throw new Error('API 502: Сервер не вернул задачу распознавания.');

  // The recognition outlives the proxy's request timeout. Start the worker
  // without awaiting it and read its progress from the status endpoint.
  void fetch(`${base}/run?id=${encodeURIComponent(job.id)}`, { headers: headers() }).catch(() => undefined);

  for (let attempt = 0; attempt < POLL_LIMIT; attempt++) {
    let response: Response;
    try {
      response = await fetch(`${base}?id=${encodeURIComponent(job.id)}`, { headers: headers(), signal });
    } catch (reason) {
      if (signal.aborted) throw reason;
      await wait(POLL_INTERVAL, signal);
      continue;
    }
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(`API ${response.status}: ${text}`);
    }
    const state = (await response.json()) as DraftStatus;
    if (state.status === 'done' && state.draft) return state.draft;
    if (state.status === 'error') {
      throw new Error(`API ${state.code ?? 502}: ${state.message ?? 'Ошибка распознавания.'}`);
    }
    await wait(POLL_INTERVAL, signal);
  }
  throw new Error('API 504: Агент не завершил распознавание вовремя.');
}

export type AgentDraft = { draft: PlanDraft; redraw: PlanRedraw };

export async function makeAgentDraft(scan: HTMLCanvasElement, walls: Wall[], signal: AbortSignal): Promise<AgentDraft> {
  const draft = await requestDraft({
    width: scan.width,
    height: scan.height,
    scan: jpeg(scan),
    overlay: jpeg(drawCandidates(scan, walls)),
    walls: walls.map(({ from, to, thickness, openings }) => ({ from, to, thickness, openings })),
  }, signal);
  const pixels = scan.getContext("2d")?.getImageData(0, 0, scan.width, scan.height);
  const cleaned = pixels ? cleanDraft(pixels, draft) : draft;
  return {
    draft: cleaned,
    redraw: pixels
      ? redrawScan(pixels, cleaned.texts ?? [])
      : { lines: [], texts: cleaned.texts ?? [] },
  };
}
