import { distance, pointOnWall, type PlanDraft, type Point, type Wall } from "./bti-plan";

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
  let checked = 0;
  const samples = 60;
  for (let index = 0; index <= samples; index++) {
    const t = index / samples;
    if (wall.openings.some(({ start, end }) => t >= start && t <= end)) continue;
    checked++;
    const x = wall.from.x + dx * t;
    const y = wall.from.y + dy * t;
    if (darkNear(scan.data, scan.width, scan.height, x + nx * half, y + ny * half, nx, ny)
      || darkNear(scan.data, scan.width, scan.height, x - nx * half, y - ny * half, nx, ny)) found++;
  }
  return checked ? found / checked : 0;
}

function projection(point: Point, origin: Point, unit: Point) {
  return (point.x - origin.x) * unit.x + (point.y - origin.y) * unit.y;
}

/** Merge collinear, similarly thick overlapping segments without losing their openings. */
function mergeOverlappingWalls(existing: Wall, addition: Wall): Wall | undefined {
  const firstLength = distance(existing.from, existing.to);
  const secondLength = distance(addition.from, addition.to);
  if (!firstLength || !secondLength) return undefined;
  const unit = { x: (existing.to.x - existing.from.x) / firstLength, y: (existing.to.y - existing.from.y) / firstLength };
  const otherUnit = { x: (addition.to.x - addition.from.x) / secondLength, y: (addition.to.y - addition.from.y) / secondLength };
  const parallel = Math.abs(unit.x * otherUnit.x + unit.y * otherUnit.y);
  const thicknessTolerance = Math.max(3, Math.min(existing.thickness, addition.thickness) * 0.15);
  if (parallel < 0.995 || Math.abs(existing.thickness - addition.thickness) > thicknessTolerance) return undefined;

  const axisTolerance = Math.max(2, Math.min(existing.thickness, addition.thickness) * 0.15);
  const crossTrack = (point: Point) => Math.abs((point.x - existing.from.x) * -unit.y + (point.y - existing.from.y) * unit.x);
  if (crossTrack(addition.from) > axisTolerance || crossTrack(addition.to) > axisTolerance) return undefined;

  const secondStart = projection(addition.from, existing.from, unit);
  const secondEnd = projection(addition.to, existing.from, unit);
  const firstLow = 0;
  const firstHigh = firstLength;
  const secondLow = Math.min(secondStart, secondEnd);
  const secondHigh = Math.max(secondStart, secondEnd);
  if (Math.min(firstHigh, secondHigh) - Math.max(firstLow, secondLow) <= 0) return undefined;

  const low = Math.min(firstLow, secondLow);
  const high = Math.max(firstHigh, secondHigh);
  const from = { x: existing.from.x + unit.x * low, y: existing.from.y + unit.y * low };
  const to = { x: existing.from.x + unit.x * high, y: existing.from.y + unit.y * high };
  const length = high - low;
  const openings = [existing, addition].flatMap((wall) => wall.openings.map((opening) => {
    const start = projection(pointOnWall(wall, opening.start), existing.from, unit);
    const end = projection(pointOnWall(wall, opening.end), existing.from, unit);
    return {
      start: Math.max(0, Math.min(start, end) - low) / length,
      end: Math.min(length, Math.max(start, end) - low) / length,
      kind: opening.kind,
    };
  })).filter(({ start, end }) => end > start);

  openings.sort((a, b) => a.start - b.start || a.end - b.end);
  const mergedOpenings = openings.reduce<typeof openings>((result, opening) => {
    const previous = result.at(-1);
    if (previous && opening.start <= previous.end) {
      previous.end = Math.max(previous.end, opening.end);
      if (opening.kind === "passage") previous.kind = "passage";
    } else result.push({ ...opening });
    return result;
  }, []);

  return { id: existing.id, from, to, thickness: Math.max(existing.thickness, addition.thickness), openings: mergedOpenings };
}

/**
 * The model may invent a wall or repeat part of a detected band. Keep additions
 * only where the scan shows the edges, and merge supported overlaps rather than
 * symmetrically deleting both segments. Similar thickness is required so a
 * thin detail cannot suppress a real exterior wall.
 */
export function cleanDraft(scan: ImageData, draft: PlanDraft): PlanDraft {
  const kept: Wall[] = [];
  for (const wall of draft.walls) {
    if (wall.id.startsWith("added-") && wallCoverage(scan, wall) < 0.5) continue;
    const match = kept.findIndex((other) => mergeOverlappingWalls(other, wall));
    if (match < 0) kept.push(wall);
    else kept[match] = mergeOverlappingWalls(kept[match], wall)!;
  }
  return { ...draft, walls: kept };
}
