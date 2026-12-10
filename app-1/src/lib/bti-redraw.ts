import type { PlanBox, PlanRedraw, PlanText, Segment } from "./bti-plan";

type Run = { start: number; end: number };
type Group = { start: number; end: number; min: number; max: number; sum: number; count: number; last: number };

const MIN_LENGTH = 11;
const MAX_GAP = 1;
const SAUVOLA_K = 0.15;
const SAUVOLA_R = 128;
const INK_FLOOR = 110;
const INK_CEILING = 236;

function luminance(data: Uint8ClampedArray, offset: number) {
  return data[offset + 3] < 128 ? 255 : (data[offset] * 77 + data[offset + 1] * 150 + data[offset + 2] * 29) >> 8;
}

/**
 * Тонкие линии скана светлее бумаги только рядом с собой, поэтому маска
 * строится адаптивно (Sauvola): порог считается по локальному среднему и
 * разбросу яркости. Фиксированный порог терял светлый чертёж и оставлял
 * только тёмную рамку листа.
 */
function inkMask(gray: Uint8Array, width: number, height: number, region?: PlanBox | null) {
  const ink = new Uint8Array(gray.length);
  const stride = width + 1;
  const sums = new Float64Array(stride * (height + 1));
  const squares = new Float64Array(stride * (height + 1));
  for (let y = 1; y <= height; y++) {
    let rowSum = 0;
    let rowSquare = 0;
    for (let x = 1; x <= width; x++) {
      const value = gray[(y - 1) * width + x - 1];
      rowSum += value;
      rowSquare += value * value;
      const index = y * stride + x;
      sums[index] = sums[index - stride] + rowSum;
      squares[index] = squares[index - stride] + rowSquare;
    }
  }

  const radius = Math.max(10, Math.min(40, Math.round(Math.min(width, height) / 24)));
  const left = region ? Math.max(0, Math.floor(region.x)) : 0;
  const top = region ? Math.max(0, Math.floor(region.y)) : 0;
  const right = region ? Math.min(width, Math.ceil(region.x + region.width)) : width;
  const bottom = region ? Math.min(height, Math.ceil(region.y + region.height)) : height;

  for (let y = top; y < bottom; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height, y + radius + 1);
    for (let x = left; x < right; x++) {
      const value = gray[y * width + x];
      if (value <= INK_FLOOR) {
        ink[y * width + x] = 1;
        continue;
      }
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width, x + radius + 1);
      const area = (x1 - x0) * (y1 - y0);
      const sum = sums[y1 * stride + x1] - sums[y0 * stride + x1] - sums[y1 * stride + x0] + sums[y0 * stride + x0];
      const square = squares[y1 * stride + x1] - squares[y0 * stride + x1] - squares[y1 * stride + x0] + squares[y0 * stride + x0];
      const mean = sum / area;
      const deviation = Math.sqrt(Math.max(0, square / area - mean * mean));
      const threshold = Math.min(INK_CEILING, Math.max(INK_FLOOR, mean * (1 + SAUVOLA_K * (deviation / SAUVOLA_R - 1))));
      if (value <= threshold) ink[y * width + x] = 1;
    }
  }
  return ink;
}

function insideRegion(text: PlanText, region: PlanBox) {
  const x = text.x + text.width / 2;
  const y = text.y + text.height / 2;
  return x >= region.x && x <= region.x + region.width && y >= region.y && y <= region.y + region.height;
}

function runs(values: Uint8Array, length: number, offset: number, stride: number): Run[] {
  const result: Run[] = [];
  let start = -1;
  let last = -1;
  for (let index = 0; index < length; index++) {
    if (values[offset + index * stride]) {
      if (start < 0) start = index;
      last = index;
    } else if (start >= 0 && index - last <= MAX_GAP) {
      continue;
    } else if (start >= 0) {
      if (last - start + 1 >= MIN_LENGTH) result.push({ start, end: last });
      start = -1;
    }
  }
  if (start >= 0 && last - start + 1 >= MIN_LENGTH) result.push({ start, end: last });
  return result;
}

/** Turn boundary pixels into straight horizontal or vertical segments. */
function extract(mask: Uint8Array, width: number, height: number, horizontal: boolean): Segment[] {
  const lines = horizontal ? height : width;
  const lineLength = horizontal ? width : height;
  const rowStride = horizontal ? width : 1;
  const stepStride = horizontal ? 1 : width;
  const groups: Group[] = [];
  let previous: Group[] = [];

  for (let line = 0; line < lines; line++) {
    const active: Group[] = [];
    for (const run of runs(mask, lineLength, line * rowStride, stepStride)) {
      let hit: Group | undefined;
      for (const group of previous) {
        if (group.last !== line - 1) continue;
        const overlap = Math.min(run.end, group.max) - Math.max(run.start, group.min);
        const shortest = Math.min(run.end - run.start, group.max - group.min);
        if (overlap < 0.7 * shortest) continue;
        if (Math.abs(run.start - group.min) > 4 || Math.abs(run.end - group.max) > 4) continue;
        hit = group;
        break;
      }
      if (hit) {
        hit.start = Math.min(hit.start, run.start);
        hit.end = Math.max(hit.end, run.end);
        hit.min = Math.min(hit.min, run.start);
        hit.max = Math.max(hit.max, run.end);
        hit.sum += line;
        hit.count++;
        hit.last = line;
        active.push(hit);
      } else {
        const group = {
          start: run.start, end: run.end, min: run.start, max: run.end,
          sum: line, count: 1, last: line,
        };
        groups.push(group);
        active.push(group);
      }
    }
    previous = active;
  }

  return groups
    .map((group) => {
      const axis = group.sum / group.count;
      return horizontal
        ? { x1: group.start, y1: axis, x2: group.end, y2: axis }
        : { x1: axis, y1: group.start, x2: axis, y2: group.end };
    })
    .filter(({ x1, y1, x2, y2 }) => Math.hypot(x2 - x1, y2 - y1) >= MIN_LENGTH);
}

type Flat = { a: number; b: number; c: number };

function flatten(segment: Segment, horizontal: boolean): Flat {
  return horizontal
    ? { a: Math.min(segment.x1, segment.x2), b: Math.max(segment.x1, segment.x2), c: (segment.y1 + segment.y2) / 2 }
    : { a: Math.min(segment.y1, segment.y2), b: Math.max(segment.y1, segment.y2), c: (segment.x1 + segment.x2) / 2 };
}

function overlapRatio(left: Flat, right: Flat) {
  const overlap = Math.min(left.b, right.b) - Math.max(left.a, right.a);
  return overlap / Math.max(1, Math.min(left.b - left.a, right.b - right.a));
}

/** Merge the two edges of a thin stroke and join collinear fragments. */
function combine(flats: Flat[]): Flat[] {
  const collapsed: Flat[] = [];
  for (const flat of [...flats].sort((left, right) => left.c - right.c)) {
    const hit = collapsed.find((other) => Math.abs(other.c - flat.c) <= 2.4
      && overlapRatio(other, flat) >= 0.65);
    if (hit) {
      hit.c = (hit.c + flat.c) / 2;
      hit.a = Math.min(hit.a, flat.a);
      hit.b = Math.max(hit.b, flat.b);
    } else {
      collapsed.push({ ...flat });
    }
  }

  let merged = collapsed;
  for (let pass = 0; pass < 2; pass++) {
    const result: Flat[] = [];
    for (const flat of [...merged].sort((left, right) => left.c - right.c || left.a - right.a)) {
      const hit = result.find((other) => {
        if (Math.abs(other.c - flat.c) > 0.9) return false;
        const gap = Math.max(other.a, flat.a) - Math.min(other.b, flat.b);
        return gap <= 4;
      });
      if (hit) {
        hit.a = Math.min(hit.a, flat.a);
        hit.b = Math.max(hit.b, flat.b);
        hit.c = (hit.c + flat.c) / 2;
      } else {
        result.push({ ...flat });
      }
    }
    merged = result;
  }
  return merged.filter(({ a, b }) => b - a >= MIN_LENGTH);
}

function unflatten(flat: Flat, horizontal: boolean): Segment {
  const c = Math.round(flat.c * 2) / 2;
  return horizontal
    ? { x1: Math.round(flat.a * 2) / 2, y1: c, x2: Math.round(flat.b * 2) / 2, y2: c }
    : { x1: c, y1: Math.round(flat.a * 2) / 2, x2: c, y2: Math.round(flat.b * 2) / 2 };
}

function bucket(lines: Segment[], vertical: boolean) {
  const map = new Map<number, Segment[]>();
  for (const line of lines) {
    const key = Math.round(vertical ? line.x1 : line.y1);
    const list = map.get(key);
    if (list) list.push(line);
    else map.set(key, [line]);
  }
  return map;
}

function nearby(map: Map<number, Segment[]>, value: number) {
  const result: Segment[] = [];
  const center = Math.round(value);
  for (let key = center - 3; key <= center + 3; key++) {
    const list = map.get(key);
    if (list) result.push(...list);
  }
  return result;
}

/** Close small gaps at corners and T-junctions without moving whole lines. */
function join(horizontal: Segment[], vertical: Segment[]) {
  const verticals = bucket(vertical, true);
  const horizontals = bucket(horizontal, false);
  for (const line of horizontal) {
    for (const point of [line.x1, line.x2]) {
      const hits = nearby(verticals, point).filter((other) => line.y1 >= Math.min(other.y1, other.y2) - 3
        && line.y1 <= Math.max(other.y1, other.y2) + 3);
      if (!hits.length) continue;
      const target = hits.reduce((best, other) => Math.abs(other.x1 - point) < Math.abs(best.x1 - point) ? other : best);
      if (Math.abs(target.x1 - point) > 3) continue;
      if (point === line.x1) line.x1 = target.x1;
      else line.x2 = target.x1;
    }
  }
  for (const line of vertical) {
    for (const point of [line.y1, line.y2]) {
      const hits = nearby(horizontals, point).filter((other) => line.x1 >= Math.min(other.x1, other.x2) - 3
        && line.x1 <= Math.max(other.x1, other.x2) + 3);
      if (!hits.length) continue;
      const target = hits.reduce((best, other) => Math.abs(other.y1 - point) < Math.abs(best.y1 - point) ? other : best);
      if (Math.abs(target.y1 - point) > 3) continue;
      if (point === line.y1) line.y1 = target.y1;
      else line.y2 = target.y1;
    }
  }
}

function dedupe(lines: Segment[], horizontal: boolean) {
  const flats = combine(lines.map((line) => flatten(line, horizontal)));
  return flats.map((flat) => unflatten(flat, horizontal));
}

function maskText(ink: Uint8Array, width: number, height: number, text: PlanText) {
  const left = Math.max(0, Math.floor(text.x) - 2);
  const top = Math.max(0, Math.floor(text.y) - 2);
  const right = Math.min(width, Math.ceil(text.x + text.width) + 2);
  const bottom = Math.min(height, Math.ceil(text.y + text.height) + 2);
  for (let y = top; y < bottom; y++) ink.fill(0, y * width + left, y * width + right);
}

/**
 * Rebuild the sheet as clean CAD line work. Text boxes are removed before the
 * line pass, so labels become real TEXT entities instead of letter outlines.
 */
export function redrawScan(scan: ImageData, texts: PlanText[] = [], region?: PlanBox | null): PlanRedraw {
  const { width, height, data } = scan;
  const gray = new Uint8Array(width * height);
  for (let index = 0; index < gray.length; index++) gray[index] = luminance(data, index * 4);
  const ink = inkMask(gray, width, height, region);
  const kept = region ? texts.filter((text) => insideRegion(text, region)) : texts;
  for (const text of kept) maskText(ink, width, height, text);

  const horizontalEdges = new Uint8Array(ink.length);
  const verticalEdges = new Uint8Array(ink.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      if (!ink[index]) continue;
      if (y === 0 || y === height - 1 || !ink[index - width] || !ink[index + width]) horizontalEdges[index] = 1;
      if (x === 0 || x === width - 1 || !ink[index - 1] || !ink[index + 1]) verticalEdges[index] = 1;
    }
  }

  const horizontal = dedupe(extract(horizontalEdges, width, height, true), true);
  const vertical = dedupe(extract(verticalEdges, width, height, false), false);
  join(horizontal, vertical);

  return {
    lines: [
      ...horizontal.filter(({ x1, x2 }) => Math.abs(x2 - x1) >= 4),
      ...vertical.filter(({ y1, y2 }) => Math.abs(y2 - y1) >= 4),
    ],
    texts: kept,
  };
}
