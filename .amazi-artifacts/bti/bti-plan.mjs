// src/lib/bti-plan.ts
var distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function pointOnWall(wall, position, offset = 0) {
  const dx = wall.to.x - wall.from.x;
  const dy = wall.to.y - wall.from.y;
  const length = Math.hypot(dx, dy);
  return {
    x: wall.from.x + dx * position - dy / length * offset,
    y: wall.from.y + dy * position + dx / length * offset
  };
}
function wallStrokes(wall) {
  const half = wall.thickness / 2;
  const strokes = [];
  function rectangle(start2, end, offset, layer) {
    if (end - start2 < 1e-6) return;
    strokes.push({
      layer,
      closed: true,
      points: [
        pointOnWall(wall, start2, -offset),
        pointOnWall(wall, end, -offset),
        pointOnWall(wall, end, offset),
        pointOnWall(wall, start2, offset)
      ]
    });
  }
  let start = 0;
  for (const opening of wall.openings) {
    rectangle(start, opening.start, half, "WALLS");
    if (opening.kind === "window") {
      rectangle(opening.start, opening.end, half * 0.35, "OPENINGS");
    } else {
      for (const edge of [opening.start, opening.end]) {
        strokes.push({ layer: "OPENINGS", points: [pointOnWall(wall, edge, -half), pointOnWall(wall, edge, half)] });
      }
    }
    start = opening.end;
  }
  rectangle(start, 1, half, "WALLS");
  return strokes;
}
function makePlanDxf(plan, mmPerPixel, imageHeight) {
  const scale = mmPerPixel ?? 1;
  if (!Number.isFinite(scale) || scale <= 0) throw new Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u043C\u0430\u0441\u0448\u0442\u0430\u0431 \u0447\u0435\u0440\u0442\u0435\u0436\u0430.");
  const layers = [
    { name: "0", color: 7 },
    { name: "WALLS", color: 7 },
    { name: "OPENINGS", color: 4 },
    { name: "CABLE_ROUTE", color: 1 }
  ];
  const strokes = [
    ...plan.walls.flatMap(wallStrokes),
    ...plan.routes.map(({ points }) => ({ layer: "CABLE_ROUTE", points }))
  ];
  const pairs = [];
  if (mmPerPixel === null) pairs.push(999, "NO SCALE - SET SCALE IN CAD");
  const write = (...values) => pairs.push(...values);
  let nextHandle = 16;
  const handle = () => (nextHandle++).toString(16).toUpperCase();
  const linetypeTable = handle();
  const layerTable = handle();
  write(
    0,
    "SECTION",
    2,
    "HEADER",
    9,
    "$ACADVER",
    1,
    "AC1015",
    9,
    "$INSUNITS",
    70,
    mmPerPixel === null ? 0 : 4,
    9,
    "$MEASUREMENT",
    70,
    1,
    9,
    "$HANDSEED",
    5,
    (nextHandle + 1 + layers.length + strokes.length).toString(16).toUpperCase(),
    0,
    "ENDSEC"
  );
  write(0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LTYPE", 5, linetypeTable, 330, 0, 100, "AcDbSymbolTable", 70, 1);
  write(
    0,
    "LTYPE",
    5,
    handle(),
    330,
    linetypeTable,
    100,
    "AcDbSymbolTableRecord",
    100,
    "AcDbLinetypeTableRecord",
    2,
    "CONTINUOUS",
    70,
    0,
    3,
    "Solid line",
    72,
    65,
    73,
    0,
    40,
    0,
    0,
    "ENDTAB"
  );
  write(0, "TABLE", 2, "LAYER", 5, layerTable, 330, 0, 100, "AcDbSymbolTable", 70, layers.length);
  for (const layer of layers) {
    write(
      0,
      "LAYER",
      5,
      handle(),
      330,
      layerTable,
      100,
      "AcDbSymbolTableRecord",
      100,
      "AcDbLayerTableRecord",
      2,
      layer.name,
      70,
      0,
      62,
      layer.color,
      6,
      "CONTINUOUS"
    );
  }
  write(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES");
  for (const stroke of strokes) {
    write(
      0,
      "LWPOLYLINE",
      5,
      handle(),
      100,
      "AcDbEntity",
      8,
      stroke.layer,
      100,
      "AcDbPolyline",
      90,
      stroke.points.length,
      70,
      stroke.closed ? 1 : 0
    );
    for (const point of stroke.points) {
      write(10, (point.x * scale).toFixed(3), 20, ((imageHeight - point.y) * scale).toFixed(3));
    }
  }
  write(0, "ENDSEC", 0, "EOF");
  return pairs.join("\r\n") + "\r\n";
}
export {
  distance,
  makePlanDxf,
  pointOnWall,
  wallStrokes
};
