import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/workspace/app-1/package.json');
const { createCanvas, loadImage } = require('@napi-rs/canvas');

const status = JSON.parse(fs.readFileSync(`/workspace/app-2/backend/runtime/bti-jobs/${process.argv[2]}.status.json`, 'utf8'));
const draft = status.draft;
const scan = await loadImage(new URL('scan.jpg', import.meta.url));
const canvas = createCanvas(scan.width, scan.height);
const context = canvas.getContext('2d');
context.drawImage(scan, 0, 0);
const px = context.getImageData(0, 0, canvas.width, canvas.height).data;
function lum(x, y) {
  const xi = Math.round(x), yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= canvas.width || yi >= canvas.height) return 255;
  const o = (yi * canvas.width + xi) * 4;
  return (px[o] * 77 + px[o + 1] * 150 + px[o + 2] * 29) >> 8;
}
function darkNear(x, y, nx, ny) {
  for (let k = -2; k <= 2; k++) if (lum(x + nx * k, y + ny * k) <= 205) return true;
  return false;
}
function edgeCoverage(wall) {
  const dx = wall.to.x - wall.from.x, dy = wall.to.y - wall.from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len, half = wall.thickness / 2;
  let dark = 0, total = 0;
  for (let i = 0; i <= 80; i++) {
    const t = i / 80;
    const x = wall.from.x + dx * t, y = wall.from.y + dy * t;
    if (darkNear(x + nx * half, y + ny * half, nx, ny) || darkNear(x - nx * half, y - ny * half, nx, ny)) dark++;
    total++;
  }
  return dark / total;
}
const walls = draft.walls.map((wall) => ({
  ...wall,
  length: Math.hypot(wall.to.x - wall.from.x, wall.to.y - wall.from.y),
  coverage: edgeCoverage(wall),
}));
const [a, b] = draft.calibration?.points ?? [{ x: 0, y: 0 }, { x: 1, y: 0 }];
const scale = draft.calibration ? draft.calibration.millimeters / Math.hypot(a.x - b.x, a.y - b.y) : null;
const openings = walls.flatMap((wall) => wall.openings.map((opening) => ({
  wall: wall.id, kind: opening.kind,
  widthMm: Math.round(wall.length * (opening.end - opening.start) * (scale ?? 1)),
  start: Number(opening.start.toFixed(2)), end: Number(opening.end.toFixed(2)),
})));
const duplicates = [];
for (let i = 0; i < walls.length; i++) for (let j = i + 1; j < walls.length; j++) {
  const p = walls[i], q = walls[j];
  const dp = Math.abs(p.from.x - p.to.x) + Math.abs(p.from.y - p.to.y);
  const dq = Math.abs(q.from.x - q.to.x) + Math.abs(q.from.y - q.to.y);
  if (dp < 1 || dq < 1) continue;
  const horizontal = Math.abs(p.from.y - p.to.y) < 2 && Math.abs(q.from.y - q.to.y) < 2 && Math.abs(p.from.y - q.from.y) < 4;
  const vertical = Math.abs(p.from.x - p.to.x) < 2 && Math.abs(q.from.x - q.to.x) < 2 && Math.abs(p.from.x - q.from.x) < 4;
  if (!horizontal && !vertical) continue;
  const axis = horizontal ? 'x' : 'y';
  const overlap = Math.min(Math.max(p.from[axis], p.to[axis]), Math.max(q.from[axis], q.to[axis]))
    - Math.max(Math.min(p.from[axis], p.to[axis]), Math.min(q.from[axis], q.to[axis]));
  if (overlap > 0.8 * Math.min(p.length, q.length) && Math.abs(p.thickness - q.thickness) < 8) {
    duplicates.push([p.id, q.id, Math.round(overlap)]);
  }
}
console.log(JSON.stringify({
  scale: scale && Number(scale.toFixed(3)),
  calibration: draft.calibration,
  walls: walls.length,
  added: walls.filter((w) => w.id.startsWith('added')).length,
  meanCoverage: Number((walls.reduce((s, w) => s + w.coverage, 0) / walls.length).toFixed(3)),
  weak: walls.filter((w) => w.coverage < 0.8).map((w) => ({ id: w.id, coverage: Number(w.coverage.toFixed(2)) })),
  openings: openings.length,
  windows: openings.filter((o) => o.kind === 'window').length,
  passages: openings.filter((o) => o.kind === 'passage').length,
  implausible: openings.filter((o) => o.widthMm < 400 || o.widthMm > 4000),
  duplicates: duplicates.slice(0, 10),
  shortWalls: walls.filter((w) => w.length < 60).map((w) => ({ id: w.id, length: Math.round(w.length), coverage: Number(w.coverage.toFixed(2)) })),
}, null, 2));
