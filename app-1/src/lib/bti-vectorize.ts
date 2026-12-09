import type { Opening, Point, Wall } from "./bti-plan";

type Run = { start: number; end: number; axis: number; width: number };
type Band = { start: number; end: number; axis: number; width: number; score: number };

function extractRuns(ink: Uint8Array, width: number, height: number, horizontal: boolean, minLength: number) {
  const across = horizontal ? width : height;
  const along = horizontal ? height : width;
  const runs: Run[] = [];
  let previous: Run[] = [];
  for (let axis = 0; axis < along; axis++) {
    const current: Run[] = [];
    let start = -1;
    let last = -1;
    let count = 0;
    for (let i = 0; i <= across; i++) {
      if (i < across && ink[horizontal ? axis * width + i : i * width + axis]) {
        if (start < 0) start = i;
        last = i;
        count++;
        continue;
      }
      if (start < 0 || (i - last <= 3 && i < across)) continue;
      const length = last - start + 1;
      if (length >= minLength && count >= length * 0.72) {
        const match = previous.find((run) => !current.includes(run)
          && Math.min(last, run.end) - Math.max(start, run.start) >= 0.85 * Math.max(length, run.end - run.start));
        if (match) {
          match.axis += 0.5;
          match.width++;
          match.start = Math.min(match.start, start);
          match.end = Math.max(match.end, last);
          current.push(match);
        } else {
          const run = { start, end: last, axis, width: 1 };
          runs.push(run);
          current.push(run);
        }
      }
      start = -1;
      count = 0;
    }
    previous = current;
  }
  // Sheet borders are usually much longer than any segment of the floor plan.
  return runs.filter((run) => run.end - run.start < across * 0.88);
}

function findBands(runs: Run[], minLength: number, maxThickness: number) {
  const pairs: { a: Run; b: Run; band: Band }[] = [];
  const sorted = [...runs].sort((a, b) => a.axis - b.axis);
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j];
      const thickness = b.axis - a.axis;
      if (thickness > maxThickness) break;
      if (thickness < Math.max(4, (a.width + b.width) / 2 + 1)) continue;
      const start = Math.max(a.start, b.start);
      const end = Math.min(a.end, b.end);
      const length = end - start;
      const comparable = length / Math.max(a.end - a.start, b.end - b.start);
      if (length < Math.max(minLength, thickness * 1.8) || comparable < 0.36) continue;
      pairs.push({
        a, b,
        band: { start, end, axis: (a.axis + b.axis) / 2, width: thickness, score: length * (0.65 + comparable) },
      });
    }
  }

  const bands: Band[] = [];
  const used = new Map<Run, Band[]>();
  for (const { a, b, band } of pairs.sort((a, b) => b.band.score - a.band.score)) {
    const occupied = [...(used.get(a) ?? []), ...(used.get(b) ?? [])];
    if (occupied.some((other) => Math.min(band.end, other.end) - Math.max(band.start, other.start) > 5)) continue;
    bands.push(band);
    for (const run of [a, b]) used.set(run, [...(used.get(run) ?? []), band]);
    if (bands.length >= 450) break;
  }
  for (const run of runs) {
    if (run.width >= 4 && run.width <= maxThickness && !used.has(run) && run.end - run.start >= minLength * 1.4) {
      bands.push({ ...run, score: run.end - run.start });
    }
  }
  return bands.sort((a, b) => a.start - b.start);
}

function bandsToWalls(bands: Band[], crossRuns: Run[], horizontal: boolean, resolution: number): Wall[] {
  const walls: Wall[] = [];
  const consumed = new Set<Band>();
  const point = (along: number, axis: number): Point => horizontal ? { x: along, y: axis } : { x: axis, y: along };
  for (const band of bands) {
    if (consumed.has(band)) continue;
    let end = band.end;
    const gaps: { start: number; end: number }[] = [];
    const hasJamb = (at: number) => crossRuns.some((run) => Math.abs(run.axis - at) <= Math.max(4, band.width * 0.35)
      && run.start <= band.axis - band.width * 0.23 && run.end >= band.axis + band.width * 0.23);
    for (const next of bands) {
      const gap = next.start - end;
      if (gap > resolution * 0.05) break;
      if (gap < -2 || consumed.has(next)) continue;
      if (Math.abs(band.axis - next.axis) > 3 || Math.abs(band.width - next.width) > Math.max(3, band.width * 0.24)) continue;
      if (gap > 4) {
        if (gap < resolution * 0.006 || !hasJamb(end) || !hasJamb(next.start)) continue;
        gaps.push({ start: end, end: next.start });
      }
      end = next.end;
      consumed.add(next);
    }
    const id = `${horizontal ? "h" : "v"}-${walls.length}`;
    const openings = gaps.map(({ start, end: gapEnd }): Opening => ({
      kind: "passage",
      start: (start - band.start) / (end - band.start), end: (gapEnd - band.start) / (end - band.start),
    }));
    walls.push({ id, from: point(band.start, band.axis), to: point(end, band.axis), thickness: band.width, openings });
  }
  return walls;
}

export function detectPlanWalls({ data, width, height }: ImageData): Wall[] {
  const resolution = Math.max(width, height);
  const ink = new Uint8Array(width * height);
  const luminance = new Uint8Array(ink.length);
  const histogram = new Uint32Array(256);
  for (let i = 0; i < ink.length; i++) {
    const offset = i * 4;
    luminance[i] = data[offset + 3] < 128 ? 255 : (data[offset] * 77 + data[offset + 1] * 150 + data[offset + 2] * 29) >> 8;
    histogram[luminance[i]]++;
  }
  let white = 255;
  let upperCount = 0;
  while (white > 0) {
    upperCount += histogram[white];
    if (upperCount >= ink.length * 0.35) break;
    white--;
  }
  const threshold = Math.min(205, white - 42);
  for (let i = 0; i < ink.length; i++) ink[i] = Number(luminance[i] <= threshold);

  const minLength = Math.max(14, resolution * 0.022);
  const maxThickness = Math.max(10, resolution * 0.043);
  const horizontal = extractRuns(ink, width, height, true, Math.max(5, resolution * 0.005));
  const vertical = extractRuns(ink, width, height, false, Math.max(5, resolution * 0.005));
  return [
    ...bandsToWalls(findBands(horizontal.filter((r) => r.end - r.start >= minLength), minLength, maxThickness), vertical, true, resolution),
    ...bandsToWalls(findBands(vertical.filter((r) => r.end - r.start >= minLength), minLength, maxThickness), horizontal, false, resolution),
  ];
}
