import { useMemo, useState } from "react";
import { Download, Eye, Layers, Minus, ZoomIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { distance, makePlanDxf, type PlanDraft, type PlanRedraw } from "@/lib/bti-plan";
import type { AgentDraft } from "@/lib/bti-agent";
import { MAX_WALL_CONCERNS, wallConcerns } from "@/lib/bti-wall-geometry";
import { BtiVectorCanvas } from "./BtiVectorCanvas";
import { BtiJunctionReview } from "./BtiJunctionReview";

export type ScanSheet = { src: string; width: number; height: number };

export function BtiPlanPreview({ sheet, fileName, draft, redraw, before, onRerun, busy }: {
  sheet: ScanSheet;
  fileName: string;
  draft: PlanDraft;
  redraw: PlanRedraw;
  before?: AgentDraft;
  onRerun: () => void;
  busy: boolean;
}) {
  const [revision, setRevision] = useState<"before" | "after">("after");
  const [activeMode, setActiveMode] = useState<"vector" | "scan" | "overlay">("overlay");
  const active = revision === "before" && before ? before : { draft, redraw };
  const activeDraft = active.draft;
  const activeRedraw = active.redraw;
  const { walls, calibration, diagnostics } = activeDraft;
  const [zoom, setZoom] = useState(1);
  const [fullSheet, setFullSheet] = useState(false);
  const [exporting, setExporting] = useState(false);
  const concerns = useMemo(() => wallConcerns(walls), [walls]);
  const fit = useMemo(() => {
    const points = [
      ...(activeRedraw.strokes ?? []).flatMap(({ points }) => points),
      ...(activeRedraw.details ?? []).flatMap((detail) => detail.type === "line" ? [detail.from, detail.to] : [
        { x: detail.center.x - detail.radius, y: detail.center.y - detail.radius },
        { x: detail.center.x + detail.radius, y: detail.center.y + detail.radius },
      ]),
      ...activeRedraw.texts.flatMap(({ x, y, width, height }) => [{ x, y }, { x: x + width, y: y + height }]),
    ];
    if (!points.length) return [0, 0, sheet.width, sheet.height];
    const margin = 0.045 * Math.max(sheet.width, sheet.height);
    const left = Math.max(0, Math.min(...points.map(({ x }) => x)) - margin);
    const top = Math.max(0, Math.min(...points.map(({ y }) => y)) - margin);
    const right = Math.min(sheet.width, Math.max(...points.map(({ x }) => x)) + margin);
    const bottom = Math.min(sheet.height, Math.max(...points.map(({ y }) => y)) + margin);
    return [left, top, right - left, bottom - top];
  }, [activeRedraw, sheet.width, sheet.height]);
  const view = fullSheet || activeMode === "overlay" ? [0, 0, sheet.width, sheet.height] : fit;

  async function downloadDxf(version: "before" | "after") {
    if (exporting) return;
    const source = version === "before" && before ? before : { draft, redraw };
    const scale = source.draft.calibration
      ? source.draft.calibration.millimeters / distance(...source.draft.calibration.points)
      : null;
    setExporting(true);
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 20));
      const data = makePlanDxf({ walls: source.draft.walls, routes: [] }, scale, sheet.height, source.redraw);
      const url = URL.createObjectURL(new Blob([data], { type: "application/dxf" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${fileName}-${version === "before" ? "До" : "После"}.dxf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      console.error("bti dxf export failed", reason);
      window.alert("Не удалось подготовить DXF. Попробуйте скачать ещё раз.");
    } finally {
      setExporting(false);
    }
  }

  function downloadJson(name: string, value: unknown) {
    downloadText(name, JSON.stringify(value, null, 2));
  }

  function downloadText(name: string, value: string) {
    const url = URL.createObjectURL(new Blob([value], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${fileName}-${revision === "before" ? "До" : "После"}-${name}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_245px] 2xl:grid-cols-[minmax(0,1fr)_290px]">
      <section aria-label="Предпросмотр черновика" className="min-w-0 overflow-hidden rounded-xl border bg-card">
        <div className="flex justify-end gap-1 border-b p-2">
          {before && <div className="mr-auto flex gap-1">
            <Button size="sm" variant={revision === "before" ? "default" : "ghost"} aria-pressed={revision === "before"} onClick={() => setRevision("before")}>До</Button>
            <Button size="sm" variant={revision === "after" ? "default" : "ghost"} aria-pressed={revision === "after"} onClick={() => setRevision("after")}>После</Button>
          </div>}
          <Button size="icon" variant="ghost" aria-label="Уменьшить" disabled={zoom === 1} onClick={() => setZoom(Math.max(1, zoom / 1.5))}><Minus size={16} /></Button>
          <Button size="icon" variant="ghost" aria-label="Увеличить" disabled={zoom >= 6} onClick={() => setZoom(Math.min(6, zoom * 1.5))}><ZoomIn size={16} /></Button>
        </div>
        <div className="h-[clamp(360px,62vh,850px)] overflow-auto bg-slate-100 dark:bg-slate-900">
          <div className="relative" style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}>
            {activeMode !== "vector" && <img src={sheet.src} alt="Исходный скан плана" className="absolute inset-0 block h-full w-full object-contain" />}
            {activeMode !== "scan" && <div className={activeMode === "overlay" ? "absolute inset-0" : "h-full w-full"}>
              <BtiVectorCanvas plan={activeRedraw} view={view} transparent={activeMode === "overlay"} />
            </div>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t p-2">
          <Button size="sm" variant={activeMode === "vector" ? "default" : "ghost"} aria-pressed={activeMode === "vector"} onClick={() => setActiveMode("vector")}>
            <Layers size={16} /> Вектор
          </Button>
          <Button size="sm" variant={activeMode === "scan" ? "default" : "ghost"} aria-pressed={activeMode === "scan"} onClick={() => setActiveMode("scan")}>
            <Eye size={16} /> Подложка
          </Button>
          <Button size="sm" variant={activeMode === "overlay" ? "default" : "ghost"} aria-pressed={activeMode === "overlay"} onClick={() => setActiveMode("overlay")}>Наложение</Button>
          <Button size="sm" variant="ghost" aria-pressed={fullSheet} onClick={() => { setFullSheet(!fullSheet); setZoom(1); }}>
            Весь лист
          </Button>
        </div>
      </section>
      <aside className="space-y-3 rounded-xl border bg-card p-4">
        <h2 className="text-sm font-semibold">{before ? `Результат ${revision === "before" ? "«До»" : "«После»"}` : "Черновик готов"}</h2>
        <p className="text-sm text-muted-foreground">Стены, проёмы, подписи и распознанные детали сохранены отдельными объектами. Слой CABLE_ROUTE оставлен пустым для трассы в CAD.</p>
        <p className="text-xs leading-relaxed text-muted-foreground">В режиме «Наложение» вектор виден поверх исходного скана. Стены и проёмы экспортируются раздельно; круговые отметки на чертеже не рисуются.</p>
        {concerns.length > 0 && <p className="rounded-md bg-amber-500/10 p-2 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
          Есть подсказки для ручной сверки ({concerns.length === MAX_WALL_CONCERNS ? "первые 100" : concerns.length}); они не меняют геометрию DXF.
        </p>}
        {concerns.length > 0 && <BtiJunctionReview src={sheet.src} redraw={activeRedraw} concerns={concerns} />}
        <p className="text-xs leading-relaxed text-muted-foreground">
          {calibration
            ? `Масштаб оценён по размеру ${calibration.millimeters.toLocaleString("ru-RU")} мм. Проверьте размер в CAD.`
            : "Агент не нашёл контрольный размер. Задайте масштаб после открытия DXF в CAD."}
        </p>
        <div className="grid grid-cols-2 gap-2">
          {before && <Button variant="outline" disabled={exporting} onClick={() => void downloadDxf("before")}><Download size={15} /> DXF «До»</Button>}
          <Button className={before ? "" : "col-span-2"} disabled={exporting} onClick={() => void downloadDxf("after")}><Download size={15} /> {exporting ? "Готовлю…" : before ? "DXF «После»" : "Скачать DXF"}</Button>
        </div>
        {diagnostics && <details className="rounded-md border p-3 text-xs">
          <summary className="cursor-pointer font-medium">Сохранённые данные прогона</summary>
          <p className="mt-2 text-muted-foreground">Модель: {diagnostics.model}; входных кандидатов: {diagnostics.candidates.length}.</p>
          <div className="mt-2 grid gap-2">
            <Button size="sm" variant="outline" onClick={() => downloadJson("candidates", diagnostics.candidates)}>Скачать кандидаты стен</Button>
            <Button size="sm" variant="outline" disabled={!diagnostics.terraJson} onClick={() => downloadText("terra-response", diagnostics.terraJson ?? "")}>Скачать JSON Terra</Button>
          </div>
        </details>}
        {before && <Button className="w-full" variant="outline" disabled={busy} onClick={onRerun}>Повторить прогон, сохранив «До»</Button>}
      </aside>
    </div>
  );
}
