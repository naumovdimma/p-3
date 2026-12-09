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
});
