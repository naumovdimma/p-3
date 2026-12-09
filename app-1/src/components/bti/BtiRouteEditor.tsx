import { useMemo, useRef, useState, type MouseEvent } from "react";
import { Check, Download, Eye, EyeOff, Minus, Route, Trash2, Undo2, ZoomIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { distance, makePlanDxf, wallStrokes, type PlanDraft, type PlanDrawing, type Point } from "@/lib/bti-plan";

export type ScanSheet = { src: string; width: number; height: number };
export type Routes = PlanDrawing["routes"];
const pointsAttr = (points: Point[]) => points.map(({ x, y }) => `${x},${y}`).join(" ");

export function BtiRouteEditor({ sheet, fileName, draft, routes, onChange }: {
  sheet: ScanSheet;
  fileName: string;
  draft: PlanDraft;
  routes: Routes;
  onChange: (routes: Routes) => void;
}) {
  const { walls, calibration } = draft;
  const svg = useRef<SVGSVGElement>(null);
  const [drawing, setDrawing] = useState(false);
  const [points, setPoints] = useState<Point[]>([]);
  const [selected, setSelected] = useState<string>();
  const [zoom, setZoom] = useState(1);
  const [scanVisible, setScanVisible] = useState(true);
  const [fullSheet, setFullSheet] = useState(false);
  const strokes = useMemo(() => walls.flatMap(wallStrokes), [walls]);
  const fit = useMemo(() => {
    const points = walls.flatMap(({ from, to }) => [from, to]);
    if (!points.length) return [0, 0, sheet.width, sheet.height];
    const margin = 0.045 * Math.max(sheet.width, sheet.height);
    const left = Math.max(0, Math.min(...points.map(({ x }) => x)) - margin);
    const top = Math.max(0, Math.min(...points.map(({ y }) => y)) - margin);
    const right = Math.min(sheet.width, Math.max(...points.map(({ x }) => x)) + margin);
    const bottom = Math.min(sheet.height, Math.max(...points.map(({ y }) => y)) + margin);
    return [left, top, right - left, bottom - top];
  }, [walls, sheet.width, sheet.height]);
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

  function download() {
    const scale = calibration ? calibration.millimeters / distance(...calibration.points) : null;
    const data = makePlanDxf({ walls, routes }, scale, sheet.height);
    const url = URL.createObjectURL(new Blob([data], { type: "application/dxf" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${fileName}.dxf`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
            {scanVisible && <image href={sheet.src} width={sheet.width} height={sheet.height} opacity={0.65} />}
            {strokes.map(({ layer, points, closed }, index) => {
              const color = layer === "WALLS" ? "#08796e" : "#2563eb";
              const attrs = { points: pointsAttr(points), stroke: color, strokeWidth: 1.4, vectorEffect: "non-scaling-stroke" };
              return closed ? <polygon key={index} {...attrs} fill={`${color}22`} /> : <polyline key={index} {...attrs} fill="none" />;
            })}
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
          <Button size="sm" variant="ghost" aria-pressed={scanVisible} onClick={() => setScanVisible(!scanVisible)}>
            {scanVisible ? <Eye size={16} /> : <EyeOff size={16} />} Подложка
          </Button>
          <Button size="sm" variant="ghost" aria-pressed={fullSheet} onClick={() => { setFullSheet(!fullSheet); setZoom(1); }}>
            Весь лист
          </Button>
        </div>
      </section>
      <aside className="space-y-3 rounded-xl border bg-card p-4">
        <h2 className="text-sm font-semibold">Черновик готов</h2>
        <p className="text-sm text-muted-foreground">Стены и проёмы можно править в CAD. Трасса сохраняется отдельным слоем.</p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {calibration
            ? `Масштаб оценён по размеру ${calibration.millimeters.toLocaleString("ru-RU")} мм. Проверьте размер в CAD.`
            : "Агент не нашёл контрольный размер. Задайте масштаб после открытия DXF в CAD."}
        </p>
        <Button className="w-full" disabled={points.length > 0} onClick={download}><Download size={16} /> Скачать DXF</Button>
      </aside>
    </div>
  );
}
