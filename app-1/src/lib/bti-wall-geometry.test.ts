import { describe, expect, it } from "vitest";
import { joinedWallStrokes, wallConcerns } from "./bti-wall-geometry";
import { makeCadPlan } from "./bti-cad";
import { makePlanDxf, type Wall } from "./bti-plan";

const wall = (
  id: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): Wall => ({
  id,
  from: { x: x1, y: y1 },
  to: { x: x2, y: y2 },
  thickness: 10,
  openings: [],
});

describe("сборка стен и проверка стыков", () => {
  it("убирает внутренние торцы в пересекающихся и совпадающих участках", () => {
    const walls = [
      wall("a", 0, 0, 100, 0),
      wall("b", 50, 0, 50, 50),
      wall("duplicate", 0, 0, 100, 0),
    ];
    const strokes = joinedWallStrokes(walls).filter(
      ({ layer }) => layer === "WALLS",
    );
    expect(strokes).toHaveLength(1);
    expect(strokes[0].points).not.toContainEqual({ x: 50, y: 0 });
    const redraw = makeCadPlan({ walls, calibration: null });
    expect(redraw.strokes).toEqual(strokes);
    expect(
      makePlanDxf({ walls, routes: [] }, null, 100, redraw).match(
        /\r\n0\r\nLWPOLYLINE\r\n/g,
      ),
    ).toHaveLength(1);
  });

  it("не сшивает неизвестный разрыв и отмечает его", () => {
    const walls = [wall("a", 0, 0, 40, 0), wall("b", 47, 0, 90, 0)];
    expect(joinedWallStrokes(walls)).toHaveLength(2);
    expect(wallConcerns(walls)).toContainEqual({
      point: { x: 43.5, y: 0 },
      kind: "gap",
    });
  });

  it("сохраняет проём и его слой в результате и DXF", () => {
    const walls = [
      {
        ...wall("a", 0, 20, 100, 20),
        openings: [{ start: 0.3, end: 0.5, kind: "passage" as const }],
      },
    ];
    const redraw = makeCadPlan({ walls, calibration: null });
    expect(
      redraw.strokes?.filter(({ layer }) => layer === "WALLS"),
    ).toHaveLength(2);
    expect(
      redraw.strokes?.filter(({ layer }) => layer === "OPENINGS"),
    ).toHaveLength(2);
    expect(makePlanDxf({ walls, routes: [] }, null, 100, redraw)).toContain(
      "8\r\nOPENINGS",
    );
  });

  it("предупреждает, если другая распознанная стена перекрывает проём", () => {
    const walls = [
      {
        ...wall("a", 0, 20, 100, 20),
        openings: [{ start: 0.3, end: 0.5, kind: "window" as const }],
      },
      wall("duplicate", 0, 20, 100, 20),
    ];
    expect(wallConcerns(walls)).toContainEqual({
      point: { x: 40, y: 20 },
      kind: "blocked-opening",
    });
  });
});
