import { normalizeAngle, textPlacement, type CadDetail } from "./bti-cad";

export type Point = { x: number; y: number };
export type Opening = { start: number; end: number; kind: "passage" | "window" };
export type Wall = { id: string; from: Point; to: Point; thickness: number; openings: Opening[] };
export type PlanDrawing = { walls: Wall[]; routes: { id: string; points: Point[] }[] };
export type Stroke = { layer: "WALLS" | "OPENINGS" | "CABLE_ROUTE"; points: Point[]; closed?: boolean };
export type Segment = { x1: number; y1: number; x2: number; y2: number };
export type PlanText = { value: string; x: number; y: number; width: number; height: number; rotation: 0 | 90 };
export type PlanBox = { x: number; y: number; width: number; height: number };
export type PlanRedraw = { lines: Segment[]; texts: PlanText[]; strokes?: Stroke[]; details?: CadDetail[] };
export type PlanDraft = {
  walls: Wall[];
  calibration: { points: [Point, Point]; millimeters: number } | null;
  texts?: PlanText[];
  details?: CadDetail[];
  diagnostics?: {
    model: string;
    candidates: Wall[];
    terraJson: string | null;
  };
  /** Область самого чертежа на листе: рамку и штампы агент исключает. */
  drawing?: PlanBox | null;
};

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function pointOnWall(wall: Wall, position: number, offset = 0): Point {
  const dx = wall.to.x - wall.from.x;
  const dy = wall.to.y - wall.from.y;
  const length = Math.hypot(dx, dy);
  return {
    x: wall.from.x + dx * position - (dy / length) * offset,
    y: wall.from.y + dy * position + (dx / length) * offset,
  };
}

export function wallStrokes(wall: Wall): Stroke[] {
  const half = wall.thickness / 2;
  const strokes: Stroke[] = [];
  function rectangle(start: number, end: number, offset: number, layer: Stroke["layer"]) {
    if (end - start < 1e-6) return;
    strokes.push({
      layer,
      closed: true,
      points: [
        pointOnWall(wall, start, -offset), pointOnWall(wall, end, -offset),
        pointOnWall(wall, end, offset), pointOnWall(wall, start, offset),
      ],
    });
  }
  let start = 0;
  for (const opening of wall.openings) {
    rectangle(start, opening.start, half, "WALLS");
    if (opening.kind === "window") {
      rectangle(opening.start, opening.end, half * 0.35, "OPENINGS");
    } else {
      // Short jamb markers keep passages editable without closing the gap.
      for (const edge of [opening.start, opening.end]) {
        strokes.push({ layer: "OPENINGS", points: [pointOnWall(wall, edge, -half), pointOnWall(wall, edge, half)] });
      }
    }
    start = opening.end;
  }
  rectangle(start, 1, half, "WALLS");
  return strokes;
}

function dxfString(value: string) {
  let result = "";
  for (const char of value.replace(/[\r\n\t]+/g, " ")) {
    const code = char.codePointAt(0) ?? 32;
    result += code >= 32 && code <= 126
      ? char
      : `\\U+${code.toString(16).toUpperCase().padStart(4, "0")}`;
  }
  return result;
}

/** Export the same geometry displayed by the vector preview. */
export function makePlanDxf(plan: PlanDrawing, mmPerPixel: number | null, imageHeight: number, redraw?: PlanRedraw) {
  const scale = mmPerPixel ?? 1;
  if (!Number.isFinite(scale) || scale <= 0) throw new Error("Некорректный масштаб чертежа.");
  const layers = ["0", "WALLS", "OPENINGS", "PLAN", "DETAILS", "COLUMNS", "TEXT", "CABLE_ROUTE"];
  const strokes = redraw?.strokes ?? (redraw ? [] : plan.walls.flatMap(wallStrokes));
  const details = redraw?.details ?? [];
  const patterns = new Map<string, {name: string; ink: number; gap: number}>();
  for (const detail of details) {
    if (detail.type !== "line" || !detail.dash) continue;
    const { ink, gap } = detail.dash;
    const key = `${ink}:${gap}`;
    if (!patterns.has(key)) patterns.set(key, { name: `BTI_DASHED_${patterns.size + 1}`, ink: ink * scale, gap: gap * scale });
  }
  const pairs: (string | number)[] = [];
  if (mmPerPixel === null) pairs.push(999, "NO SCALE - SET SCALE IN CAD");
  const write = (...values: (string | number)[]) => pairs.push(...values);
  let nextHandle = 0x10;
  const handle = () => (nextHandle++).toString(16).toUpperCase();
  const linetypeTable = handle();
  const layerTable = handle();
  const styleTable = handle();
  write(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1015", 9, "$DWGCODEPAGE", 3, "ANSI_1251",
    9, "$INSUNITS", 70, mmPerPixel === null ? 0 : 4, 9, "$MEASUREMENT", 70, 1,
    9, "$HANDSEED", 5, "FFFF", 0, "ENDSEC");
  write(0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LTYPE", 5, linetypeTable, 330, 0, 100, "AcDbSymbolTable", 70, 1 + patterns.size);
  const lineType = (name: string, total: number, lengths: number[]) => {
    write(0, "LTYPE", 5, handle(), 330, linetypeTable, 100, "AcDbSymbolTableRecord", 100, "AcDbLinetypeTableRecord",
      2, name, 70, 0, 3, name, 72, 65, 73, lengths.length, 40, total);
    for (const length of lengths) write(49, length, 74, 0);
  };
  lineType("CONTINUOUS", 0, []);
  for (const { name, ink, gap } of patterns.values()) lineType(name, ink + gap, [ink, -gap]);
  write(0, "ENDTAB", 0, "TABLE", 2, "LAYER", 5, layerTable, 330, 0, 100, "AcDbSymbolTable", 70, layers.length);
  for (const layer of layers) {
    write(0, "LAYER", 5, handle(), 330, layerTable, 100, "AcDbSymbolTableRecord", 100, "AcDbLayerTableRecord",
      2, layer, 70, 0, 62, layer === "CABLE_ROUTE" ? 1 : 7, 6, "CONTINUOUS");
  }
  write(0, "ENDTAB", 0, "TABLE", 2, "STYLE", 5, styleTable, 330, 0, 100, "AcDbSymbolTable", 70, 1);
  write(0, "STYLE", 5, handle(), 330, styleTable, 100, "AcDbSymbolTableRecord", 100, "AcDbTextStyleTableRecord",
    2, "STANDARD", 70, 0, 40, 0, 41, 1, 50, 0, 71, 0, 42, 2.5, 3, "txt", 4, "");
  write(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES");
  const x = (value: number) => (value * scale).toFixed(3);
  const y = (value: number) => ((imageHeight - value) * scale).toFixed(3);
  const entity = (type: string, layer: string) => write(0, type, 5, handle(), 100, "AcDbEntity", 8, layer);
  const line = (from: Point, to: Point, layer: string, pattern?: string) => {
    entity("LINE", layer);
    if (pattern) write(6, pattern);
    write(100, "AcDbLine", 10, x(from.x), 20, y(from.y), 30, 0, 11, x(to.x), 21, y(to.y), 31, 0);
  };
  const polyline = (stroke: Stroke) => {
    entity("LWPOLYLINE", stroke.layer);
    write(100, "AcDbPolyline", 90, stroke.points.length, 70, stroke.closed ? 1 : 0);
    for (const point of stroke.points) write(10, x(point.x), 20, y(point.y));
  };
  for (const stroke of strokes) polyline(stroke);
  for (const segment of redraw?.lines ?? []) line({ x: segment.x1, y: segment.y1 }, { x: segment.x2, y: segment.y2 }, "PLAN");
  for (const detail of details) {
    if (detail.type === "line") {
      const pattern = detail.dash && patterns.get(`${detail.dash.ink}:${detail.dash.gap}`);
      line(detail.from, detail.to, detail.layer, pattern ? pattern.name : undefined);
      continue;
    }
    entity(detail.type.toUpperCase(), detail.layer);
    write(100, "AcDbCircle", 10, x(detail.center.x), 20, y(detail.center.y), 30, 0, 40, x(detail.radius));
    // Scan angles grow clockwise (Y down); DXF angles grow counterclockwise.
    if (detail.type === "arc") write(100, "AcDbArc", 50, normalizeAngle(-detail.endAngle), 51, normalizeAngle(-detail.startAngle));
  }
  for (const text of redraw?.texts ?? []) {
    const placement = textPlacement(text);
    entity("TEXT", "TEXT");
    write(100, "AcDbText", 10, x(placement.x), 20, y(placement.y), 30, 0,
      40, x(placement.size), 1, dxfString(text.value), 50, text.rotation, 7, "STANDARD");
  }
  // Routes are drawn in CAD; the layer is present without plan entities.
  write(0, "ENDSEC", 0, "EOF");
  return pairs.join("\r\n") + "\r\n";
}
