import { describe, expect, it } from "vitest";
import { makePlanDxf, wallStrokes, type Wall } from "./bti-plan";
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

  it("экспортирует масштабированную геометрию в DXF с отдельным слоем трассы", () => {
    const dxf = makePlanDxf({
      walls: [wall],
      routes: [{ id: "route", points: [{ x: 20, y: 50 }, { x: 70, y: 50 }, { x: 70, y: 80 }] }],
    }, 20, 200);
    expect(dxf).toContain("$INSUNITS\r\n70\r\n4");
    expect(dxf).toContain("8\r\nWALLS\r\n100\r\nAcDbPolyline\r\n90\r\n4\r\n70\r\n1");
    expect(dxf).toContain("8\r\nCABLE_ROUTE\r\n100\r\nAcDbPolyline\r\n90\r\n3\r\n70\r\n0");
    expect(dxf).toContain("10\r\n400.000\r\n20\r\n3000.000\r\n10\r\n1400.000");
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
