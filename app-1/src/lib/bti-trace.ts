import type { Point, TracePath } from "@/lib/bti-plan";

type Bitmap = { data: Uint8ClampedArray; width: number; height: number };
type Options = { threshold?: number; epsilon?: number; minArea?: number };

const DEFAULTS = { threshold: 165, epsilon: 0.45, minArea: 1.5 };

/**
 * Vectorizes every dark mark of the sheet (walls, dimension lines, hatching,
 * labels) into closed polygons in pixel coordinates. Contour positions are
 * interpolated between pixels, so the result follows the drawing smoothly.
 */
export function traceScan(image: Bitmap, options: Options = {}): TracePath[] {
  const threshold = options.threshold ?? DEFAULTS.threshold;
  const epsilon = options.epsilon ?? DEFAULTS.epsilon;
  const minArea = options.minArea ?? DEFAULTS.minArea;
  const { width, height } = image;
  if (width < 2 || height < 2) return [];

  const gray = new Uint8Array(width * height);
  for (let i = 0, pixel = 0; i < image.data.length; i += 4, pixel++) {
    gray[pixel] = (image.data[i] * 299 + image.data[i + 1] * 587 + image.data[i + 2] * 114) / 1000;
  }
  const dark = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && gray[y * width + x] < threshold;
  const ratio = (a: number, b: number) => Math.max(0, Math.min(1, (threshold - a) / (b - a || 1)));

  const coordinates = new Map<string, Point>();
  const edge = (horizontal: boolean, x: number, y: number) => {
    const key = `${horizontal ? "h" : "v"}:${x}:${y}`;
    if (!coordinates.has(key)) {
      coordinates.set(key, horizontal
        ? { x: x + 0.5 + ratio(gray[y * width + x], gray[y * width + x + 1]), y: y + 0.5 }
        : { x: x + 0.5, y: y + 0.5 + ratio(gray[y * width + x], gray[(y + 1) * width + x]) });
    }
    return key;
  };
  const at = (x: number, y: number, side: "T" | "R" | "B" | "L") =>
    side === "T" ? edge(true, x, y)
      : side === "B" ? edge(true, x, y + 1)
        : side === "L" ? edge(false, x, y)
          : edge(false, x + 1, y);

  const segments: [string, string][] = [];
  const add = (first: string, second: string) => segments.push([first, second]);
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const a = dark(x, y), b = dark(x + 1, y), c = dark(x + 1, y + 1), d = dark(x, y + 1);
      const index = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
      if (!index || index === 15) continue;
      const T = () => at(x, y, "T"), R = () => at(x, y, "R"), B = () => at(x, y, "B"), L = () => at(x, y, "L");
      switch (index) {
        case 1: add(L(), T()); break;
        case 2: add(T(), R()); break;
        case 3: add(L(), R()); break;
        case 4: add(R(), B()); break;
        case 5: {
          const center = (gray[y * width + x] + gray[y * width + x + 1]
            + gray[(y + 1) * width + x] + gray[(y + 1) * width + x + 1]) / 4;
          if (center < threshold) { add(L(), T()); add(R(), B()); } else { add(L(), B()); add(T(), R()); }
          break;
        }
        case 6: add(T(), B()); break;
        case 7: add(L(), B()); break;
        case 8: add(B(), L()); break;
        case 9: add(T(), B()); break;
        case 10: {
          const center = (gray[y * width + x] + gray[y * width + x + 1]
            + gray[(y + 1) * width + x] + gray[(y + 1) * width + x + 1]) / 4;
          if (center < threshold) { add(T(), R()); add(B(), L()); } else { add(T(), B()); add(R(), L()); }
          break;
        }
        case 11: add(R(), B()); break;
        case 12: add(R(), L()); break;
        case 13: add(T(), R()); break;
        case 14: add(L(), T()); break;
      }
    }
  }
  if (!segments.length) return [];

  const incident = new Map<string, number[]>();
  segments.forEach((segment, index) => {
    for (const key of segment) {
      const list = incident.get(key);
      if (list) list.push(index); else incident.set(key, [index]);
    }
  });

  const used = new Uint8Array(segments.length);
  const paths: Point[][] = [];
  for (let start = 0; start < segments.length; start++) {
    if (used[start]) continue;
    used[start] = 1;
    const keys = [segments[start][0], segments[start][1]];
    let closed = false;
    for (let guard = 0; guard <= segments.length; guard++) {
      const current = keys[keys.length - 1];
      if (current === keys[0] && keys.length > 3) { closed = true; break; }
      const candidates = incident.get(current);
      let next = -1;
      if (candidates) for (const index of candidates) if (!used[index]) { next = index; break; }
      if (next < 0) break;
      used[next] = 1;
      const segment = segments[next];
      keys.push(segment[0] === current ? segment[1] : segment[0]);
    }
    if (!closed || keys.length < 4) continue;
    const points = keys.slice(0, -1).map((key) => coordinates.get(key)).filter((point): point is Point => !!point);
    const simplified = simplify(points, epsilon);
    if (simplified.length > 2 && Math.abs(area(simplified)) >= minArea) paths.push(simplified);
  }
  return paths.map((points) => ({ points }));
}

function simplify(points: Point[], epsilon: number): Point[] {
  if (points.length < 3) return points;
  const first = points[0], last = points[points.length - 1];
  const dx = last.x - first.x, dy = last.y - first.y;
  const norm = Math.hypot(dx, dy) || 1;
  let index = -1, distance = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const current = Math.abs(dy * points[i].x - dx * points[i].y + last.x * first.y - last.y * first.x) / norm;
    if (current > distance) { distance = current; index = i; }
  }
  if (distance <= epsilon || index < 0) return [first, last];
  const left = simplify(points.slice(0, index + 1), epsilon);
  const right = simplify(points.slice(index), epsilon);
  return [...left.slice(0, -1), ...right];
}

function area(points: Point[]) {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}
