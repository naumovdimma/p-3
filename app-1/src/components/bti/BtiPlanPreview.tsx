import { useMemo, useState } from "react";
import { Download, Eye, Layers, Minus, ZoomIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { distance, makePlanDxf, type PlanDraft, type PlanRedraw } from "@/lib/bti-plan";
import { MAX_WALL_CONCERNS, wallConcerns } from "@/lib/bti-wall-geometry";
import { BtiVectorCanvas } from "./BtiVectorCanvas";
import { BtiJunctionReview } from "./BtiJunctionReview";

export type ScanSheet = { src: string; width: number; height: number };

export function BtiPlanPreview({ sheet, fileName, draft, redraw }: {
  sheet: ScanSheet;
  fileName: string;
  draft: PlanDraft;
  redraw: PlanRedraw;
}) {
  const { walls, calibration } = draft;
  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState<"vector" | "scan">("vector");
  const [fullSheet, setFullSheet] = useState(false);
  const [exporting, setExporting] = useState(false);
  const concerns = useMemo(() => wallConcerns(walls), [walls]);
  const fit = useMemo(() => {
    const points = [
      ...(redraw.strokes ?? []).flatMap(({ points }) => points),
      ...(redraw.details ?? []).flatMap((detail) => detail.type === "line" ? [detail.from, detail.to] : [
        { x: detail.center.x - detail.radius, y: detail.center.y - detail.radius },
        { x: detail.center.x + detail.radius, y: detail.center.y + detail.radius },
      ]),
      ...redraw.texts.flatMap(({ x, y, width, height }) => [{ x, y }, { x: x + width, y: y + height }]),
    ];
    if (!points.length) return [0, 0, sheet.width, sheet.height];
    const margin = 0.045 * Math.max(sheet.width, sheet.height);
    const left = Math.max(0, Math.min(...points.map(({ x }) => x)) - margin);
    const top = Math.max(0, Math.min(...points.map(({ y }) => y)) - margin);
    const right = Math.min(sheet.width, Math.max(...points.map(({ x }) => x)) + margin);
    const bottom = Math.min(sheet.height, Math.max(...points.map(({ y }) => y)) + margin);
    return [left, top, right - left, bottom - top];
  }, [redraw, sheet.width, sheet.height]);
  const view = fullSheet ? [0, 0, sheet.width, sheet.height] : fit;

  async function download() {
    if (exporting) return;
    const scale = calibration ? calibration.millimeters / distance(...calibration.points) : null;
    setExporting(true);
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 20));
      const data = makePlanDxf({ walls, routes: [] }, scale, sheet.height, redraw);
      const url = URL.createObjectURL(new Blob([data], { type: "application/dxf" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${fileName}.dxf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      console.error("bti dxf export failed", reason);
      window.alert("Не удалось подготовить DXF. Попробуйте скачать ещё раз.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_245px] 2xl:grid-cols-[minmax(0,1fr)_290px]">
      <section aria-label="Предпросмотр черновика" className="min-w-0 overflow-hidden rounded-xl border bg-card">
        <div className="flex justify-end gap-1 border-b p-2">
          <Button size="icon" variant="ghost" aria-label="Уменьшить" disabled={zoom === 1} onClick={() => setZoom(Math.max(1, zoom / 1.5))}><Minus size={16} /></Button>
          <Button size="icon" variant="ghost" aria-label="Увеличить" disabled={zoom >= 6} onClick={() => setZoom(Math.min(6, zoom * 1.5))}><ZoomIn size={16} /></Button>
        </div>
        <div className="h-[clamp(360px,62vh,850px)] overflow-auto bg-slate-100 dark:bg-slate-900">
          <div style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}>
            {mode === "scan"
              ? <img src={sheet.src} alt="Исходный скан плана" className="block h-full w-full object-contain" />
              : <BtiVectorCanvas plan={redraw} view={view} concerns={concerns} />}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t p-2">
          <Button size="sm" variant={mode === "vector" ? "default" : "ghost"} aria-pressed={mode === "vector"} onClick={() => setMode("vector")}>
            <Layers size={16} /> Вектор
          </Button>
          <Button size="sm" variant={mode === "scan" ? "default" : "ghost"} aria-pressed={mode === "scan"} onClick={() => setMode("scan")}>
            <Eye size={16} /> Подложка
          </Button>
          <Button size="sm" variant="ghost" aria-pressed={fullSheet} onClick={() => { setFullSheet(!fullSheet); setZoom(1); }}>
            Весь лист
          </Button>
        </div>
      </section>
      <aside className="space-y-3 rounded-xl border bg-card p-4">
        <h2 className="text-sm font-semibold">Черновик готов</h2>
        <p className="text-sm text-muted-foreground">Стены, проёмы, подписи и распознанные детали сохранены отдельными объектами. Слой CABLE_ROUTE оставлен пустым для трассы в CAD.</p>
        <p className="text-xs leading-relaxed text-muted-foreground">На экране открыт перерисованный лист — он же уходит в DXF. Кнопка «Подложка» показывает исходный скан для сверки.</p>
        {concerns.length > 0 && <p className="rounded-md bg-amber-500/10 p-2 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
          Оранжевым отмечены места для сверки: возможные разрывы или перекрытые проёмы ({concerns.length === MAX_WALL_CONCERNS ? "первые 100" : concerns.length}). Это подсказки, не подтверждённые ошибки; в DXF отметки не попадают.
        </p>}
        {concerns.length > 0 && <BtiJunctionReview src={sheet.src} redraw={redraw} concerns={concerns} />}
        <p className="text-xs leading-relaxed text-muted-foreground">
          {calibration
            ? `Масштаб оценён по размеру ${calibration.millimeters.toLocaleString("ru-RU")} мм. Проверьте размер в CAD.`
            : "Агент не нашёл контрольный размер. Задайте масштаб после открытия DXF в CAD."}
        </p>
        <Button className="w-full" disabled={exporting} onClick={download}>
          <Download size={16} /> {exporting ? "Готовлю DXF…" : "Скачать DXF"}
        </Button>
      </aside>
    </div>
  );
}
