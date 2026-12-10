export type Point = { x: number; y: number };
export type Opening = { start: number; end: number; kind: "passage" | "window" };
export type Wall = { id: string; from: Point; to: Point; thickness: number; openings: Opening[] };
export type PlanDrawing = { walls: Wall[]; routes: { id: string; points: Point[] }[] };
export type Stroke = { layer: "WALLS" | "OPENINGS" | "CABLE_ROUTE"; points: Point[]; closed?: boolean };
export type Segment = { x1: number; y1: number; x2: number; y2: number };
export type PlanText = { value: string; x: number; y: number; width: number; height: number; rotation: 0 | 90 };
export type PlanBox = { x: number; y: number; width: number; height: number };
export type PlanRedraw = { lines: Segment[]; texts: PlanText[] };
export type PlanDraft = {
  walls: Wall[];
  calibration: { points: [Point, Point]; millimeters: number } | null;
  texts?: PlanText[];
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

/**
 * Write the redrawn sheet as real CAD entities: every straight line is a
 * separate LINE, every label an editable TEXT. When no redraw is supplied the
 * walls are exported as closed polylines (the old behaviour).
 */
export function makePlanDxf(plan: PlanDrawing, mmPerPixel: number | null, imageHeight: number, redraw?: PlanRedraw) {
  const scale = mmPerPixel ?? 1;
  if (!Number.isFinite(scale) || scale <= 0) throw new Error("Некорректный масштаб чертежа.");
  const drawn = redraw && (redraw.lines.length > 0 || redraw.texts.length > 0) ? redraw : undefined;
  const layers = drawn
    ? [
      { name: "0", color: 7 }, { name: "PLAN", color: 7 },
      { name: "TEXT", color: 7 }, { name: "CABLE_ROUTE", color: 1 },
    ]
    : [
      { name: "0", color: 7 }, { name: "WALLS", color: 7 },
      { name: "OPENINGS", color: 4 }, { name: "CABLE_ROUTE", color: 1 },
    ];
  const strokes: Stroke[] = drawn ? [] : plan.walls.flatMap(wallStrokes);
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
  write(0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LTYPE", 5, linetypeTable, 330, 0, 100, "AcDbSymbolTable", 70, 1);
  write(0, "LTYPE", 5, handle(), 330, linetypeTable, 100, "AcDbSymbolTableRecord", 100, "AcDbLinetypeTableRecord",
    2, "CONTINUOUS", 70, 0, 3, "Solid line", 72, 65, 73, 0, 40, 0, 0, "ENDTAB");
  write(0, "TABLE", 2, "LAYER", 5, layerTable, 330, 0, 100, "AcDbSymbolTable", 70, layers.length);
  for (const layer of layers) {
    write(0, "LAYER", 5, handle(), 330, layerTable, 100, "AcDbSymbolTableRecord", 100, "AcDbLayerTableRecord",
      2, layer.name, 70, 0, 62, layer.color, 6, "CONTINUOUS");
  }
  write(0, "ENDTAB", 0, "TABLE", 2, "STYLE", 5, styleTable, 330, 0, 100, "AcDbSymbolTable", 70, 1);
  write(0, "STYLE", 5, handle(), 330, styleTable, 100, "AcDbSymbolTableRecord", 100, "AcDbTextStyleTableRecord",
    2, "STANDARD", 70, 0, 40, 0, 41, 1, 50, 0, 71, 0, 42, 2.5, 3, "txt", 4, "");
  write(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES");
  if (drawn) {
    for (const line of drawn.lines) {
      write(0, "LINE", 5, handle(), 100, "AcDbEntity", 8, "PLAN", 100, "AcDbLine",
        10, (line.x1 * scale).toFixed(3), 20, ((imageHeight - line.y1) * scale).toFixed(3), 30, 0,
        11, (line.x2 * scale).toFixed(3), 21, ((imageHeight - line.y2) * scale).toFixed(3), 31, 0);
    }
    for (const text of drawn.texts) {
      const vertical = text.rotation === 90;
      const x = vertical ? text.x + text.width : text.x;
      const y = vertical ? imageHeight - (text.y + text.height) : imageHeight - (text.y + text.height * 0.8);
      // For vertical labels the glyph height runs across the box, not along it.
      const height = Math.max(0.5, (vertical ? text.width : text.height) * scale * 0.7);
      write(0, "TEXT", 5, handle(), 100, "AcDbEntity", 8, "TEXT", 100, "AcDbText",
        10, (x * scale).toFixed(3), 20, (y * scale).toFixed(3), 30, 0,
        40, height.toFixed(3), 1, dxfString(text.value), 50, vertical ? 90 : 0, 7, "STANDARD");
    }
  } else {
    for (const stroke of strokes) {
      write(0, "LWPOLYLINE", 5, handle(), 100, "AcDbEntity", 8, stroke.layer, 100, "AcDbPolyline",
        90, stroke.points.length, 70, stroke.closed ? 1 : 0);
      for (const point of stroke.points) {
        write(10, (point.x * scale).toFixed(3), 20, ((imageHeight - point.y) * scale).toFixed(3));
      }
    }
  }
  for (const route of plan.routes) {
    write(0, "LWPOLYLINE", 5, handle(), 100, "AcDbEntity", 8, "CABLE_ROUTE", 100, "AcDbPolyline",
      90, route.points.length, 70, 0);
    for (const point of route.points) {
      write(10, (point.x * scale).toFixed(3), 20, ((imageHeight - point.y) * scale).toFixed(3));
    }
  }
  write(0, "ENDSEC", 0, "EOF");
  return pairs.join("\r\n") + "\r\n";
}
