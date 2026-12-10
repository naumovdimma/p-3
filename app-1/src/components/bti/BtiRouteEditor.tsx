import { useMemo, useRef, useState, type MouseEvent } from "react";
import { Check, Download, Eye, Layers, Minus, Route, Trash2, Undo2, ZoomIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { distance, makePlanDxf, type PlanDraft, type PlanDrawing, type PlanRedraw, type Point } from "@/lib/bti-plan";

export type ScanSheet = { src: string; width: number; height: number };
export type Routes = PlanDrawing["routes"];
const pointsAttr = (points: Point[]) => points.map(({ x, y }) => `${x},${y}`).join(" ");

export function BtiRouteEditor({ sheet, fileName, draft, redraw, routes, onChange }: {
  sheet: ScanSheet;
  fileName: string;
  draft: PlanDraft;
  redraw: PlanRedraw;
  routes: Routes;
  onChange: (routes: Routes) => void;
}) {
  const { walls, calibration } = draft;
  const svg = useRef<SVGSVGElement>(null);
  const [drawing, setDrawing] = useState(false);
  const [points, setPoints] = useState<Point[]>([]);
  const [selected, setSelected] = useState<string>();
  const [zoom, setZoom] = useState(1);
  // Показываем перерисованный лист сразу: подложка нужна только для сверки.
  const [mode, setMode] = useState<"vector" | "scan">(redraw.lines.length || redraw.texts.length ? "vector" : "scan");
  const [fullSheet, setFullSheet] = useState(false);
  const [exporting, setExporting] = useState(false);
  const fit = useMemo(() => {
    // Рамка вида повторяет то, что уходит в DXF: линии перерисовки и подписи.
    const points = redraw.lines.length
      ? [
        ...redraw.lines.flatMap(({ x1, y1, x2, y2 }) => [{ x: x1, y: y1 }, { x: x2, y: y2 }]),
        ...redraw.texts.flatMap(({ x, y, width, height }) => [{ x, y }, { x: x + width, y: y + height }]),
      ]
      : walls.flatMap(({ from, to }) => [from, to]);
    if (!points.length) return [0, 0, sheet.width, sheet.height];
    const margin = 0.045 * Math.max(sheet.width, sheet.height);
    const left = Math.max(0, Math.min(...points.map(({ x }) => x)) - margin);
    const top = Math.max(0, Math.min(...points.map(({ y }) => y)) - margin);
    const right = Math.min(sheet.width, Math.max(...points.map(({ x }) => x)) + margin);
    const bottom = Math.min(sheet.height, Math.max(...points.map(({ y }) => y)) + margin);
    return [left, top, right - left, bottom - top];
  }, [redraw, walls, sheet.width, sheet.height]);
  const view = fullSheet ? [0, 0, sheet.width, sheet.height] : fit;

  function onPlanClick(event: MouseEvent<SVGSVGElement>) {
    if (!drawing) {
      const target = (event.target as Element).closest<SVGGElement>("[data-route]");
      setSelected(target?.dataset.route);
      return;
    }
    const transform = svg.current?.getScreenCTM();
    if (!transform) return;
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
    if (x < 0 || y < 0 || x > sheet.width || y > sheet.height) return;
    const point = { x, y };
    if (!points.length || distance(points[points.length - 1], point) >= 1) setPoints([...points, point]);
  }

  function stopRoute() {
    setDrawing(false);
    setPoints([]);
  }

  function finishRoute() {
    if (points.length < 2) return;
    const id = crypto.randomUUID();
    onChange([...routes, { id, points }]);
    setSelected(id);
    stopRoute();
  }

  async function download() {
    if (exporting) return;
    const scale = calibration ? calibration.millimeters / distance(...calibration.points) : null;
    setExporting(true);
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 20));
      const data = makePlanDxf(
        { walls, routes }, scale, sheet.height,
        redraw.lines.length || redraw.texts.length ? redraw : undefined,
      );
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
        <div className="flex flex-wrap items-center gap-2 border-b p-2">
          {drawing ? (
            <>
              <Button size="sm" onClick={finishRoute} disabled={points.length < 2}><Check size={16} /> Завершить трассу</Button>
              <Button size="icon" variant="ghost" aria-label="Убрать последнюю точку" disabled={!points.length} onClick={() => setPoints(points.slice(0, -1))}><Undo2 size={16} /></Button>
              <Button size="sm" variant="ghost" onClick={stopRoute}>Отмена</Button>
            </>
          ) : (
            <>
              <Button size="sm" onClick={() => { setSelected(undefined); setDrawing(true); }}><Route size={16} /> Нарисовать трассу</Button>
              {selected && <Button size="sm" variant="ghost" onClick={() => { onChange(routes.filter(({ id }) => id !== selected)); setSelected(undefined); }}><Trash2 size={16} /> Удалить трассу</Button>}
            </>
          )}
          <div className="ml-auto flex items-center gap-1">
            <Button size="icon" variant="ghost" aria-label="Уменьшить" disabled={zoom === 1} onClick={() => setZoom(Math.max(1, zoom / 1.5))}><Minus size={16} /></Button>
            <Button size="icon" variant="ghost" aria-label="Увеличить" disabled={zoom >= 6} onClick={() => setZoom(Math.min(6, zoom * 1.5))}><ZoomIn size={16} /></Button>
          </div>
        </div>
        {drawing && <p className="border-b px-3 py-2 text-sm text-muted-foreground">Щёлкайте по плану, чтобы поставить точки трассы.</p>}
        <div className="h-[clamp(360px,62vh,850px)] overflow-auto bg-slate-100 dark:bg-slate-900">
          <svg
            ref={svg} viewBox={view.join(" ")} aria-label="План этажа"
            className={drawing ? "block cursor-crosshair select-none" : "block select-none"}
            style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}
            onClick={onPlanClick}
          >
            <rect width={sheet.width} height={sheet.height} fill="white" />
            {mode === "scan" ? (
              <image href={sheet.src} width={sheet.width} height={sheet.height} />
            ) : (
              <g aria-label="Векторный план">
                {redraw.lines.map(({ x1, y1, x2, y2 }, index) => (
                  <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#111827" strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
                ))}
                {redraw.texts.map((text, index) => {
                  const x = text.rotation === 90 ? text.x + text.width / 2 : text.x;
                  const y = text.rotation === 90 ? text.y + text.height : text.y + text.height * 0.8;
                  return (
                    <text
                      key={`text-${index}`} x={x} y={y} fill="#111827"
                      fontSize={Math.max(6, (text.rotation === 90 ? text.width : text.height) * 0.8)} fontFamily="Arial, sans-serif"
                      transform={text.rotation === 90 ? `rotate(-90 ${x} ${y})` : undefined}
                    >{text.value}</text>
                  );
                })}
              </g>
            )}
            {routes.map(({ id, points }) => (
              <g key={id} data-route={id} className={drawing ? undefined : "cursor-pointer"}>
                <polyline points={pointsAttr(points)} fill="none" stroke="transparent" strokeWidth={12} vectorEffect="non-scaling-stroke" />
                <polyline points={pointsAttr(points)} fill="none" stroke={id === selected ? "#9333ea" : "#dc5326"} strokeWidth={2.2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </g>
            ))}
            <g pointerEvents="none">
              <polyline points={pointsAttr(points)} fill="none" stroke="#dc5326" strokeWidth={2} vectorEffect="non-scaling-stroke" />
              {points.map(({ x, y }, index) => <circle key={index} cx={x} cy={y} r={4} fill="#dc5326" />)}
            </g>
          </svg>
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
        <p className="text-sm text-muted-foreground">Агент перерисовал лист прямыми линиями: стены, проёмы, размеры и подписи — отдельные объекты в масштабе чертежа. Трасса сохраняется на слое CABLE_ROUTE.</p>
        <p className="text-xs leading-relaxed text-muted-foreground">На экране открыт перерисованный лист — он же уходит в DXF. Кнопка «Подложка» показывает исходный скан для сверки.</p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {calibration
            ? `Масштаб оценён по размеру ${calibration.millimeters.toLocaleString("ru-RU")} мм. Проверьте размер в CAD.`
            : "Агент не нашёл контрольный размер. Задайте масштаб после открытия DXF в CAD."}
        </p>
        <Button className="w-full" disabled={points.length > 0 || exporting} onClick={download}>
          <Download size={16} /> {exporting ? "Готовлю DXF…" : "Скачать DXF"}
        </Button>
      </aside>
    </div>
  );
}
