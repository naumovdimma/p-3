import { describe, expect, it } from "vitest";
import { makePlanDxf, wallStrokes, type Wall } from "./bti-plan";
import { makeCadPlan } from "./bti-cad";
import { detectPlanWalls } from "./bti-vectorize";

describe("Планы БТИ", () => {
  const wall: Wall = { id: "wall", from: { x: 10, y: 30 }, to: { x: 110, y: 30 }, thickness: 10, openings: [] };

  it("оставляет разрыв для проёма", () => {
    const updated: Wall = { ...wall, openings: [{ start: 0.3, end: 0.5, kind: "passage" }] };
    const strokes = wallStrokes(updated);
    expect(strokes.filter(({ layer }) => layer === "WALLS").map(({ points }) => points.map(({ x }) => x))).toEqual([
      [10, 40, 40, 10], [60, 110, 110, 60],
    ]);
    expect(strokes.filter(({ layer }) => layer === "OPENINGS")).toHaveLength(2);
  });

  it("выгружает черновик без единиц, если масштаб неизвестен", () => {
    const dxf = makePlanDxf({ walls: [wall], routes: [] }, null, 200);
    expect(dxf).toContain("999\r\nNO SCALE - SET SCALE IN CAD");
    expect(dxf).toContain("$INSUNITS\r\n70\r\n0");
    expect(dxf).toContain("2\r\nCABLE_ROUTE");
  });

  it("оставляет слой трассы пустым даже при переданных точках", () => {
    const dxf = makePlanDxf({
      walls: [wall],
      routes: [{ id: "route", points: [{ x: 20, y: 50 }, { x: 70, y: 50 }] }],
    }, 20, 200);
    expect(dxf).toContain("$INSUNITS\r\n70\r\n4");
    expect(dxf).toContain("8\r\nWALLS\r\n100\r\nAcDbPolyline\r\n90\r\n4\r\n70\r\n1");
    expect(dxf).toContain("2\r\nCABLE_ROUTE");
    expect(dxf).not.toContain("8\r\nCABLE_ROUTE");
  });

  it("сохраняет ARC, CIRCLE и один штриховой LINE как на CAD Samples", () => {
    const walls: Wall[] = [{ ...wall, openings: [{ start: 0.3, end: 0.5, kind: "window" }] }];
    const plan = makeCadPlan({ walls, calibration: null, details: [
      { type: "arc", layer: "DETAILS", center: { x: 30, y: 70 }, radius: 12, startAngle: 330, endAngle: 60 },
      { type: "circle", layer: "COLUMNS", center: { x: 90, y: 80 }, radius: 5 },
      { type: "line", layer: "DETAILS", from: { x: 10, y: 100 }, to: { x: 170, y: 100 }, dash: { ink: 12, gap: 6 } },
    ] });
    const dxf = makePlanDxf({ walls, routes: [] }, 20, 200, plan);
    expect(dxf).toContain("8\r\nOPENINGS\r\n100\r\nAcDbPolyline");
    expect(dxf).toContain("40\r\n240.000\r\n100\r\nAcDbArc\r\n50\r\n300\r\n51\r\n30");
    expect(dxf).toContain("8\r\nCOLUMNS\r\n100\r\nAcDbCircle\r\n10\r\n1800.000\r\n20\r\n2400.000\r\n30\r\n0\r\n40\r\n100.000");
    expect(dxf).toContain("40\r\n360\r\n49\r\n240\r\n74\r\n0\r\n49\r\n-120");
    expect(dxf).toContain("8\r\nDETAILS\r\n6\r\nBTI_DASHED_1\r\n100\r\nAcDbLine");
    expect(dxf.match(/\r\n0\r\nLINE\r\n/g)).toHaveLength(1);
  });

  it("перерисовывает лист линиями и редактируемым текстом", () => {
    const redraw = {
      lines: [
        { x1: 10, y1: 20, x2: 110, y2: 20 },
        { x1: 10, y1: 20, x2: 10, y2: 120 },
      ],
      texts: [
        { value: "1 ЭТАЖ", x: 20, y: 30, width: 60, height: 14, rotation: 0 as const },
        { value: "10.03", x: 30, y: 40, width: 12, height: 50, rotation: 90 as const },
      ],
    };
    const dxf = makePlanDxf(
      { walls: [wall], routes: [{ id: "route", points: [{ x: 0, y: 0 }, { x: 10, y: 10 }] }] },
      20, 200, redraw,
    );
    expect(dxf).toContain("2\r\nPLAN");
    expect(dxf).toContain("2\r\nTEXT");
    expect(dxf).toContain("$INSUNITS\r\n70\r\n4");
    expect(dxf).toContain("8\r\nPLAN\r\n100\r\nAcDbLine");
    expect(dxf).toContain("0\r\nTEXT");
    expect(dxf).toContain("1\r\n1 \\U+042D\\U+0422\\U+0410\\U+0416");
    expect(dxf).toContain("40\r\n168.000\r\n1\r\n10.03\r\n50\r\n90");
    expect(dxf).not.toContain("8\r\nCABLE_ROUTE");
    expect(dxf).toContain("2\r\nWALLS");
  });

  it("находит пару граней стены и проём по разрыву с двумя торцами", () => {
    const width = 300;
    const height = 220;
    const data = new Uint8ClampedArray(width * height * 4).fill(255);
    function ink(x: number, y: number) { data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3); }
    for (const [left, right] of [[45, 122], [136, 259]]) {
      for (let x = left; x <= right; x++) { ink(x, 100); ink(x, 111); }
      for (let y = 100; y <= 111; y++) { ink(left, y); ink(right, y); }
    }
    const walls = detectPlanWalls({ width, height, data, colorSpace: "srgb" });
    expect(walls).toHaveLength(1);
    expect(walls[0]).toMatchObject({ from: { x: 45, y: 105.5 }, to: { x: 259, y: 105.5 }, thickness: 11 });
    expect(walls[0].openings).toHaveLength(1);
    expect(walls[0].openings[0].start).toBeCloseTo(77 / 214);
  });
});
