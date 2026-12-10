import { describe, expect, it } from "vitest";
import { cleanDraft, wallCoverage } from "./bti-draft-cleanup";
import type { PlanDraft, Wall } from "./bti-plan";

function raster() {
  const width = 200;
  const height = 200;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const dark = (x: number, y: number) => {
    const offset = (y * width + x) * 4;
    data[offset] = 0;
    data[offset + 1] = 0;
    data[offset + 2] = 0;
  };
  for (let x = 20; x < 180; x++) {
    dark(x, 45);
    dark(x, 55);
  }
  return { data, width, height } as ImageData;
}

const wall = (id: string, y: number, from = 20, to = 180, thickness = 10): Wall => ({
  id,
  from: { x: from, y },
  to: { x: to, y },
  thickness,
  openings: [],
});

const draft = (walls: Wall[]): PlanDraft => ({ walls, calibration: null });

describe("BTI draft cleanup", () => {
  it("measures edges of a drawn wall", () => {
    expect(wallCoverage(raster(), wall("candidate-1", 50))).toBeGreaterThan(0.9);
    expect(wallCoverage(raster(), wall("added-1", 120))).toBeLessThan(0.1);
  });

  it("drops invented additions and duplicates", () => {
    const result = cleanDraft(raster(), draft([
      wall("candidate-1", 50),
      wall("added-1", 50, 20, 180),
      wall("added-2", 120),
    ]));
    expect(result.walls.map((item) => item.id)).toEqual(["candidate-1"]);
  });

  it("keeps additions supported by drawn edges", () => {
    const result = cleanDraft(raster(), draft([
      wall("candidate-1", 50, 20, 100),
      wall("added-1", 50, 100, 180),
    ]));
    expect(result.walls.map((item) => item.id)).toEqual(["candidate-1", "added-1"]);
  });

  it("merges contained duplicate segments instead of deleting both and keeps their openings", () => {
    const result = cleanDraft(raster(), draft([
      { ...wall("candidate-1", 50), openings: [{ start: 0.2, end: 0.3, kind: "window" }] },
      wall("added-1", 50, 20, 100),
      wall("added-2", 50, 20, 180),
    ]));
    expect(result.walls).toHaveLength(1);
    expect(result.walls[0].from.x).toBe(20);
    expect(result.walls[0].to.x).toBe(180);
    expect(result.walls[0].openings).toEqual([{ start: 0.2, end: 0.3, kind: "window" }]);
  });

  it("does not treat a thin nearby line as a duplicate of a thick wall", () => {
    const scan = raster();
    for (let x = 20; x < 180; x++) {
      for (const y of [49, 51]) {
        const offset = (y * scan.width + x) * 4;
        scan.data[offset] = scan.data[offset + 1] = scan.data[offset + 2] = 0;
      }
    }
    const result = cleanDraft(scan, draft([
      wall("candidate-1", 50, 20, 180, 10),
      wall("added-1", 50, 20, 180, 2),
    ]));
    expect(result.walls.map((item) => item.id)).toEqual(["candidate-1", "added-1"]);
  });

  it("joins overlapping exterior segments with a small scan-alignment offset and keeps both openings", () => {
    const result = cleanDraft(raster(), draft([
      { ...wall("candidate-1", 50, 20, 150, 40), openings: [{ start: 0.6, end: 0.7, kind: "passage" }] },
      { ...wall("candidate-2", 55, 80, 180, 40), openings: [{ start: 0, end: 0.05, kind: "window" }] },
    ]));
    expect(result.walls).toHaveLength(1);
    expect(result.walls[0].from.x).toBe(20);
    expect(result.walls[0].to.x).toBe(180);
    expect(result.walls[0].openings).toEqual([
      { start: 0.375, end: 0.40625, kind: "window" },
      { start: 0.4875, end: 0.56875, kind: "passage" },
    ]);
  });

  it("does not reject a supported wall because its passage and window have no wall edges", () => {
    const scan = raster();
    const expected: Wall = {
      ...wall("added-1", 50, 20, 180),
      openings: [
        { start: 0.16, end: 0.36, kind: "passage" },
        { start: 0.64, end: 0.78, kind: "window" },
      ],
    };
    for (const opening of expected.openings) {
      const start = Math.floor(20 + 160 * opening.start);
      const end = Math.ceil(20 + 160 * opening.end);
      for (let x = start; x <= end; x++) {
        for (const y of [45, 55]) {
          const offset = (y * scan.width + x) * 4;
          scan.data[offset] = scan.data[offset + 1] = scan.data[offset + 2] = 255;
        }
      }
    }
    const result = cleanDraft(scan, draft([expected]));
    expect(wallCoverage(scan, expected)).toBeGreaterThan(0.9);
    expect(result.walls.map((item) => item.id)).toEqual(["added-1"]);
  });
});
