import type { PlanDraft, Wall } from "./bti-plan";

function luminance(data: Uint8ClampedArray, width: number, height: number, x: number, y: number) {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= width || yi >= height) return 255;
  const offset = (yi * width + xi) * 4;
  return (data[offset] * 77 + data[offset + 1] * 150 + data[offset + 2] * 29) >> 8;
}

function darkNear(data: Uint8ClampedArray, width: number, height: number, x: number, y: number, nx: number, ny: number) {
  for (let step = -2; step <= 2; step++) {
    if (luminance(data, width, height, x + nx * step, y + ny * step) <= 205) return true;
  }
  return false;
}

/** Share of the wall length whose drawn edge is present on the scan. */
export function wallCoverage(scan: ImageData, wall: Wall) {
  const dx = wall.to.x - wall.from.x;
  const dy = wall.to.y - wall.from.y;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;
  const half = wall.thickness / 2;
  let found = 0;
  const samples = 60;
  for (let index = 0; index <= samples; index++) {
    const t = index / samples;
    const x = wall.from.x + dx * t;
    const y = wall.from.y + dy * t;
    if (darkNear(scan.data, scan.width, scan.height, x + nx * half, y + ny * half, nx, ny)
      || darkNear(scan.data, scan.width, scan.height, x - nx * half, y - ny * half, nx, ny)) found++;
  }
  return found / (samples + 1);
}

function duplicate(wall: Wall, walls: Wall[]) {
  const dx = Math.abs(wall.to.x - wall.from.x);
  const dy = Math.abs(wall.to.y - wall.from.y);
  const horizontal = dy <= 2;
  const length = Math.hypot(dx, dy);
  return walls.some((other) => {
    if (other.id === wall.id) return false;
    if (horizontal ? Math.abs(other.to.y - other.from.y) > 2 : Math.abs(other.to.x - other.from.x) > 2) return false;
    const axis = horizontal ? "y" : "x";
    const along = horizontal ? "x" : "y";
    if (Math.abs(wall.from[axis] - other.from[axis]) > Math.max(4, 0.5 * wall.thickness)) return false;
    const overlap = Math.min(Math.max(wall.from[along], wall.to[along]), Math.max(other.from[along], other.to[along]))
      - Math.max(Math.min(wall.from[along], wall.to[along]), Math.min(other.from[along], other.to[along]));
    return overlap > 0.8 * Math.min(length, Math.hypot(other.to.x - other.from.x, other.to.y - other.from.y));
  });
}

/**
 * The model may invent a wall that closes the outline or repeat a detected
 * band. Keep additions only where the scan actually shows drawn edges and no
 * detected wall already covers the same line.
 */
export function cleanDraft(scan: ImageData, draft: PlanDraft): PlanDraft {
  const kept = draft.walls.filter((wall) => {
    if (!wall.id.startsWith("added-")) return true;
    if (duplicate(wall, draft.walls)) return false;
    return wallCoverage(scan, wall) >= 0.5;
  });
  return { ...draft, walls: kept };
}
